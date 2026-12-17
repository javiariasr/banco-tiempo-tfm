'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
    ExchangeStatus,
    NotificationType,
    TransactionType,
    WorkshopStatus,
} from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { formatHours } from '@/lib/workshops';
import { parseWorkshopForm, type WorkshopFormState } from '@/lib/workshop-form';
import { RATE_LIMIT_MESSAGES, consumeRateLimit } from '@/lib/rate-limit';

/** Errores de negocio cuyo mensaje se puede mostrar al usuario. */
class WorkshopError extends Error {}

const withError = (path: string, message: string) => `${path}?error=${encodeURIComponent(message)}`;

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

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
});

// 1. Publicar un taller. Con useActionState: si algo no es válido devuelve los
//    errores por campo y el formulario conserva lo escrito (Hito 5, bloque 5.7).
export async function createWorkshop(_prev: WorkshopFormState, formData: FormData): Promise<WorkshopFormState> {
    const user = await requireUser();

    const { data, errors } = parseWorkshopForm(formData);
    if (!data) return { errors };
    if (!(await consumeRateLimit(user.id, 'publish'))) {
        return { errors: {}, message: RATE_LIMIT_MESSAGES.publish };
    }

    let workshopId: string;
    try {
        const workshop = await prisma.workshop.create({
            data: { ...data, providerId: user.id },
        });
        workshopId = workshop.id;
    } catch (error) {
        console.error('Error al publicar el taller:', error);
        return { errors: {}, message: 'No se ha podido publicar el taller. Inténtalo de nuevo.' };
    }

    revalidatePath('/');
    redirect(`/workshops/${workshopId}?created=1`);
}

// 2. Reservar plaza: retiene la duración en Escrow y crea la reserva (Exchange
//    ACCEPTED). Nunca se venden más plazas que maxParticipants.
export async function bookWorkshop(workshopId: string) {
    const user = await requireUser();
    const path = `/workshops/${workshopId}`;

    let exchangeId: string | null = null;
    let errorMessage: string | null = null;

    try {
        exchangeId = await prisma.$transaction(async (tx) => {
            const workshop = await tx.workshop.findUnique({
                where: { id: workshopId },
                select: {
                    id: true,
                    title: true,
                    providerId: true,
                    durationHours: true,
                    scheduledAt: true,
                },
            });
            if (!workshop) {
                throw new WorkshopError('El taller no existe.');
            }
            if (workshop.providerId === user.id) {
                throw new WorkshopError('No puedes reservar plaza en tu propio taller.');
            }

            // a) Ocupar una plaza de forma condicionada. Es la primera escritura y
            //    bloquea la fila del taller: de varias reservas simultáneas por la
            //    última plaza, solo una la consigue.
            const seat = await tx.workshop.updateMany({
                where: {
                    id: workshop.id,
                    status: WorkshopStatus.OPEN,
                    scheduledAt: { gt: new Date() },
                    bookedCount: { lt: tx.workshop.fields.maxParticipants },
                },
                data: { bookedCount: { increment: 1 } },
            });
            if (seat.count === 0) {
                throw new WorkshopError('No quedan plazas libres o el taller ya no admite reservas.');
            }

            // b) Una sola reserva activa por persona. Se comprueba DESPUÉS de ocupar
            //    la plaza: con la fila del taller bloqueada, un doble clic del mismo
            //    usuario ve aquí la reserva de la otra petición y se deshace.
            const existing = await tx.exchange.count({
                where: {
                    workshopId: workshop.id,
                    requesterId: user.id,
                    status: { not: ExchangeStatus.CANCELLED },
                },
            });
            if (existing > 0) {
                throw new WorkshopError('Ya tienes plaza en este taller.');
            }

            // c) Retener la duración en Escrow con comprobación de saldo atómica
            const held = await tx.user.updateMany({
                where: { id: user.id, availableHours: { gte: workshop.durationHours } },
                data: {
                    availableHours: { decrement: workshop.durationHours },
                    heldHours: { increment: workshop.durationHours },
                },
            });
            if (held.count === 0) {
                throw new WorkshopError(
                    `Necesitas ${formatHours(workshop.durationHours)} disponibles para reservar plaza.`
                );
            }

            // d) La reserva es un intercambio normal ya aceptado, con la fecha del taller
            const exchange = await tx.exchange.create({
                data: {
                    workshopId: workshop.id,
                    requesterId: user.id,
                    providerId: workshop.providerId,
                    hoursAmount: workshop.durationHours,
                    status: ExchangeStatus.ACCEPTED,
                    scheduledAt: workshop.scheduledAt,
                },
            });

            await tx.transaction.create({
                data: {
                    userId: user.id,
                    exchangeId: exchange.id,
                    type: TransactionType.ESCROW_HOLD,
                    amount: workshop.durationHours,
                    description: `Reserva de plaza en el taller: ${workshop.title}`,
                },
            });

            const attendee = await tx.user.findUnique({ where: { id: user.id }, select: { name: true } });
            await createNotification(
                {
                    userId: workshop.providerId,
                    type: NotificationType.WORKSHOP_BOOKED,
                    title: 'Nueva reserva en tu taller',
                    body: `${attendee?.name ?? 'Alguien'} ha reservado plaza en «${workshop.title}».`,
                    link: path,
                },
                tx
            );

            return exchange.id;
        });
    } catch (error) {
        errorMessage =
            error instanceof WorkshopError ? error.message : 'No se ha podido reservar la plaza. Inténtalo de nuevo.';
    }

    if (errorMessage || !exchangeId) {
        redirect(withError(path, errorMessage ?? 'No se ha podido reservar la plaza.'));
    }

    revalidatePath('/', 'layout');
    redirect(`${path}?booked=1`);
}

// 3. El ponente cancela el taller completo (solo antes de que empiece): se
//    devuelven todas las reservas activas en una única transacción.
export async function cancelWorkshop(workshopId: string) {
    const user = await requireUser();
    const path = `/workshops/${workshopId}`;
    let errorMessage: string | null = null;

    try {
        await prisma.$transaction(async (tx) => {
            // Primera escritura: OPEN → CANCELLED condicionado (bloquea nuevas reservas)
            const cancelled = await tx.workshop.updateMany({
                where: {
                    id: workshopId,
                    providerId: user.id,
                    status: WorkshopStatus.OPEN,
                    scheduledAt: { gt: new Date() },
                },
                data: { status: WorkshopStatus.CANCELLED, bookedCount: 0 },
            });
            if (cancelled.count === 0) {
                throw new WorkshopError('Solo puedes cancelar un taller tuyo que todavía no haya empezado.');
            }

            const workshop = await tx.workshop.findUniqueOrThrow({
                where: { id: workshopId },
                select: { title: true, scheduledAt: true },
            });
            const bookings = await tx.exchange.findMany({
                where: { workshopId, status: ExchangeStatus.ACCEPTED },
                select: { id: true, requesterId: true, hoursAmount: true },
            });

            for (const booking of bookings) {
                const ok = await transitionExchangeStatus(
                    tx,
                    booking.id,
                    [ExchangeStatus.ACCEPTED],
                    ExchangeStatus.CANCELLED
                );
                if (!ok) continue; // cambió en paralelo (p. ej. disputa): lo gestiona moderación

                await tx.user.update({
                    where: { id: booking.requesterId },
                    data: {
                        heldHours: { decrement: booking.hoursAmount },
                        availableHours: { increment: booking.hoursAmount },
                    },
                });
                await tx.transaction.create({
                    data: {
                        userId: booking.requesterId,
                        exchangeId: booking.id,
                        type: TransactionType.ESCROW_RELEASE,
                        amount: booking.hoursAmount,
                        description: `Devolución por cancelación del taller: ${workshop.title}`,
                    },
                });
                await createNotification(
                    {
                        userId: booking.requesterId,
                        type: NotificationType.WORKSHOP_CANCELLED,
                        title: 'Taller cancelado',
                        body: `El taller «${workshop.title}» del ${dateFormatter.format(workshop.scheduledAt)} se ha cancelado. Te hemos devuelto ${formatHours(booking.hoursAmount)}.`,
                        link: path,
                    },
                    tx
                );
            }
        });
    } catch (error) {
        errorMessage =
            error instanceof WorkshopError ? error.message : 'No se ha podido cancelar el taller. Inténtalo de nuevo.';
    }

    if (errorMessage) {
        redirect(withError(path, errorMessage));
    }

    revalidatePath('/', 'layout');
    redirect(`${path}?cancelled=1`);
}
