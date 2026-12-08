'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    NotificationType,
    Prisma,
    ServiceModality,
    TransactionType,
} from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import { formatHours } from '@/lib/format';

/**
 * Errores de negocio cuyo mensaje se puede mostrar tal cual al usuario. Cualquier
 * otro error se sustituye por un mensaje genérico para no filtrar detalles internos.
 */
class HelpRequestError extends Error {}

function userMessage(error: unknown, fallback: string): string {
    return error instanceof HelpRequestError ? error.message : fallback;
}

function withError(path: string, message: string): string {
    return `${path}?error=${encodeURIComponent(message)}`;
}

async function requireUser() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }
    return user;
}

// 1. Publicar una petición «Busco ayuda». No retiene horas: solo se comprueba
//    que el autor tenga saldo suficiente en este momento.
export async function createHelpRequest(formData: FormData) {
    const user = await requireUser();

    const title = String(formData.get('title') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const category = String(formData.get('category') || '').trim();
    const modalityRaw = String(formData.get('modality') || '');
    const hoursRaw = Number(formData.get('hoursOffered'));

    let validationError: string | null = null;
    if (title.length < 5 || title.length > 100) {
        validationError = 'El título debe tener entre 5 y 100 caracteres.';
    } else if (description.length < 15 || description.length > 1500) {
        validationError = 'La descripción debe tener entre 15 y 1500 caracteres.';
    } else if (!HELP_REQUEST_CATEGORIES.includes(category)) {
        validationError = 'Selecciona una categoría válida.';
    } else if (modalityRaw !== ServiceModality.ONLINE && modalityRaw !== ServiceModality.IN_PERSON) {
        validationError = 'Selecciona una modalidad válida.';
    } else if (Number.isNaN(hoursRaw) || hoursRaw < 0.5 || hoursRaw > 10) {
        validationError = 'Las horas ofrecidas deben estar entre 0.5 y 10.';
    }

    if (validationError) {
        redirect(withError('/help-requests/new', validationError));
    }

    const hoursOffered = Math.round(hoursRaw * 2) / 2;

    const author = await prisma.user.findUnique({
        where: { id: user.id },
        select: { availableHours: true },
    });
    if (!author || author.availableHours < hoursOffered) {
        redirect(
            withError(
                '/help-requests/new',
                'No tienes horas disponibles suficientes para ofrecer esa cantidad.'
            )
        );
    }

    const helpRequest = await prisma.helpRequest.create({
        data: {
            title,
            description,
            category,
            modality: modalityRaw as ServiceModality,
            hoursOffered,
            requesterId: user.id,
        },
    });

    revalidatePath('/');
    revalidatePath(`/users/${user.id}`);
    redirect(`/help-requests/${helpRequest.id}?created=1`);
}

// 2. Ofrecerse como ayudante (o volver a ofrecerse tras haber retirado la oferta).
export async function offerHelp(requestId: string, formData: FormData) {
    const user = await requireUser();
    const path = `/help-requests/${requestId}`;
    const message = String(formData.get('message') || '').trim().slice(0, 500) || null;

    let errorMessage: string | null = null;
    try {
        await prisma.$transaction(async (tx) => {
            const request = await tx.helpRequest.findUnique({
                where: { id: requestId },
                select: { id: true, title: true, status: true, requesterId: true },
            });

            if (!request) {
                throw new HelpRequestError('La petición no existe.');
            }
            if (request.requesterId === user.id) {
                throw new HelpRequestError('No puedes ofrecerte a tu propia petición.');
            }
            if (request.status !== HelpRequestStatus.OPEN) {
                throw new HelpRequestError('Esta petición ya no admite ofertas.');
            }

            const existing = await tx.helpOffer.findUnique({
                where: { requestId_helperId: { requestId, helperId: user.id } },
                select: { status: true },
            });

            if (existing && existing.status !== HelpOfferStatus.WITHDRAWN) {
                throw new HelpRequestError('Ya te has ofrecido para esta petición.');
            }

            if (existing) {
                // Reactivar una oferta retirada; condicionado por si llegan dos envíos a la vez
                const reactivated = await tx.helpOffer.updateMany({
                    where: { requestId, helperId: user.id, status: HelpOfferStatus.WITHDRAWN },
                    data: { status: HelpOfferStatus.PENDING, message },
                });
                if (reactivated.count === 0) {
                    throw new HelpRequestError('Ya te has ofrecido para esta petición.');
                }
            } else {
                await tx.helpOffer.create({
                    data: { requestId, helperId: user.id, message },
                });
            }

            const helper = await tx.user.findUnique({
                where: { id: user.id },
                select: { name: true },
            });

            await createNotification(
                {
                    userId: request.requesterId,
                    type: NotificationType.HELP_OFFER_RECEIVED,
                    title: 'Alguien se ofrece a ayudarte',
                    body: `${helper?.name ?? 'Un usuario'} se ha ofrecido para «${request.title}».`,
                    link: path,
                },
                tx
            );
        });
    } catch (error) {
        // Dos envíos simultáneos del mismo usuario chocan con @@unique([requestId, helperId])
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            errorMessage = 'Ya te has ofrecido para esta petición.';
        } else {
            errorMessage = userMessage(error, 'No se ha podido enviar tu oferta. Inténtalo de nuevo.');
        }
    }

    if (errorMessage) {
        redirect(withError(path, errorMessage));
    }

    revalidatePath('/', 'layout');
    redirect(`${path}?offered=1`);
}

// 3. El ayudante retira su oferta mientras siga pendiente.
export async function withdrawOffer(offerId: string) {
    const user = await requireUser();

    const offer = await prisma.helpOffer.findUnique({
        where: { id: offerId },
        select: { requestId: true, helperId: true },
    });
    if (!offer || offer.helperId !== user.id) {
        redirect('/');
    }

    const path = `/help-requests/${offer.requestId}`;
    const withdrawn = await prisma.helpOffer.updateMany({
        where: { id: offerId, helperId: user.id, status: HelpOfferStatus.PENDING },
        data: { status: HelpOfferStatus.WITHDRAWN },
    });

    if (withdrawn.count === 0) {
        redirect(withError(path, 'La oferta ya no está pendiente y no se puede retirar.'));
    }

    revalidatePath('/', 'layout');
    redirect(path);
}

// 4. El autor acepta una oferta: transacción atómica que asigna la petición,
//    retiene las horas en Escrow y crea el intercambio directamente en ACCEPTED.
export async function acceptOffer(offerId: string) {
    const user = await requireUser();

    const offerRef = await prisma.helpOffer.findUnique({
        where: { id: offerId },
        select: { requestId: true },
    });
    if (!offerRef) {
        redirect('/');
    }
    const path = `/help-requests/${offerRef.requestId}`;

    let exchangeId: string | null = null;
    let errorMessage: string | null = null;

    try {
        exchangeId = await prisma.$transaction(async (tx) => {
            const offer = await tx.helpOffer.findUnique({
                where: { id: offerId },
                include: {
                    helper: { select: { id: true, name: true } },
                    request: {
                        select: {
                            id: true,
                            title: true,
                            hoursOffered: true,
                            requesterId: true,
                            requester: { select: { name: true } },
                        },
                    },
                },
            });

            if (!offer || offer.request.requesterId !== user.id) {
                throw new HelpRequestError('No puedes aceptar esta oferta.');
            }
            if (offer.helperId === user.id) {
                throw new HelpRequestError('No puedes aceptar tu propia oferta.');
            }

            const { request } = offer;

            // a) Asignar la petición de forma condicionada (OPEN → MATCHED). Es la
            //    primera escritura: de dos aceptaciones simultáneas solo una pasa.
            const matched = await tx.helpRequest.updateMany({
                where: { id: request.id, status: HelpRequestStatus.OPEN },
                data: { status: HelpRequestStatus.MATCHED },
            });
            if (matched.count === 0) {
                throw new HelpRequestError('La petición ya no está abierta.');
            }

            // b) Marcar la oferta como aceptada, solo si sigue pendiente (el ayudante
            //    podría haberla retirado en paralelo).
            const accepted = await tx.helpOffer.updateMany({
                where: { id: offer.id, status: HelpOfferStatus.PENDING },
                data: { status: HelpOfferStatus.ACCEPTED },
            });
            if (accepted.count === 0) {
                throw new HelpRequestError('El ayudante ha retirado su oferta.');
            }

            // c) Retener horas en Escrow con comprobación de saldo atómica
            const held = await tx.user.updateMany({
                where: { id: user.id, availableHours: { gte: request.hoursOffered } },
                data: {
                    availableHours: { decrement: request.hoursOffered },
                    heldHours: { increment: request.hoursOffered },
                },
            });
            if (held.count === 0) {
                throw new HelpRequestError(
                    'No tienes horas disponibles suficientes para aceptar esta oferta.'
                );
            }

            // d) Crear el intercambio ya aceptado: autor = solicitante (paga), ayudante = proveedor (cobra)
            const exchange = await tx.exchange.create({
                data: {
                    helpRequestId: request.id,
                    requesterId: user.id,
                    providerId: offer.helperId,
                    hoursAmount: request.hoursOffered,
                    status: ExchangeStatus.ACCEPTED,
                    notes: offer.message,
                },
            });

            // e) Asiento contable de retención
            await tx.transaction.create({
                data: {
                    userId: user.id,
                    exchangeId: exchange.id,
                    type: TransactionType.ESCROW_HOLD,
                    amount: request.hoursOffered,
                    description: `Retención Escrow por petición de ayuda: ${request.title}`,
                },
            });

            // f) Notificar al ayudante elegido y al resto de candidatos
            await createNotification(
                {
                    userId: offer.helperId,
                    type: NotificationType.HELP_OFFER_ACCEPTED,
                    title: '¡Te han elegido para ayudar!',
                    body: `${request.requester.name} ha aceptado tu oferta para «${request.title}» (${formatHours(request.hoursOffered)}).`,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            const others = await tx.helpOffer.findMany({
                where: { requestId: request.id, status: HelpOfferStatus.PENDING },
                select: { helperId: true },
            });
            for (const other of others) {
                await createNotification(
                    {
                        userId: other.helperId,
                        type: NotificationType.HELP_OFFER_NOT_SELECTED,
                        title: 'Petición asignada a otra persona',
                        body: `«${request.title}» se ha asignado a otro ayudante. ¡Gracias por ofrecerte!`,
                        link: path,
                    },
                    tx
                );
            }

            return exchange.id;
        });
    } catch (error) {
        errorMessage = userMessage(error, 'No se ha podido aceptar la oferta. Inténtalo de nuevo.');
    }

    if (errorMessage || !exchangeId) {
        redirect(withError(path, errorMessage ?? 'No se ha podido aceptar la oferta.'));
    }

    revalidatePath('/', 'layout');
    redirect(`/exchanges/${exchangeId}`);
}

// 5. El autor cierra una petición abierta (sin intercambio activo).
export async function closeHelpRequest(requestId: string) {
    const user = await requireUser();
    const path = `/help-requests/${requestId}`;

    const closed = await prisma.helpRequest.updateMany({
        where: { id: requestId, requesterId: user.id, status: HelpRequestStatus.OPEN },
        data: { status: HelpRequestStatus.CLOSED },
    });

    if (closed.count === 0) {
        redirect(withError(path, 'Solo puedes cerrar una petición propia que siga abierta.'));
    }

    revalidatePath('/', 'layout');
    redirect(path);
}
