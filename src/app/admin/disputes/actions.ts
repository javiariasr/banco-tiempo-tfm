'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
    DisputeStatus,
    ExchangeStatus,
    NotificationType,
    TransactionType,
} from '@prisma/client';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { computeWorkshopDisputeShares } from '@/lib/workshop-rules';
import { formatHours } from '@/lib/format';

const VALID_RESOLUTIONS = new Set<DisputeStatus>([
    DisputeStatus.RESOLVED_REFUND,
    DisputeStatus.RESOLVED_RELEASE,
    DisputeStatus.RESOLVED_SPLIT,
]);

const RESOLUTION_LABELS: Record<
    Exclude<DisputeStatus, 'OPEN'>,
    { title: string; summary: string }
> = {
    RESOLVED_REFUND: {
        title: 'Disputa resuelta: reembolso al solicitante',
        summary: 'Se ha devuelto el 100 % de las horas reservadas al solicitante.',
    },
    RESOLVED_RELEASE: {
        title: 'Disputa resuelta: liberación al proveedor',
        summary: 'Se ha liberado el 100 % de las horas reservadas al proveedor.',
    },
    RESOLVED_SPLIT: {
        title: 'Disputa resuelta: reparto 50 / 50',
        summary: 'Las horas reservadas se han repartido a partes iguales (50 % / 50 %).',
    },
};

export async function resolveDispute(disputeId: string, formData: FormData) {
    const admin = await requireAdminUser();

    const resolutionRaw = String(formData.get('resolution') || '') as DisputeStatus;
    const resolutionNote = String(formData.get('resolutionNote') || '').trim() || null;

    if (!VALID_RESOLUTIONS.has(resolutionRaw)) {
        redirect(
            `/admin/disputes?error=${encodeURIComponent('Tipo de resolución no válido.')}`
        );
    }

    if (resolutionNote && resolutionNote.length > 1000) {
        redirect(
            `/admin/disputes?error=${encodeURIComponent(
                'La nota de resolución no puede superar los 1000 caracteres.'
            )}`
        );
    }

    const resolution = resolutionRaw as Exclude<DisputeStatus, 'OPEN'>;
    let resolvedExchangeId: string | null = null;

    try {
        resolvedExchangeId = await prisma.$transaction(async (tx) => {
            const dispute = await tx.dispute.findUnique({
                where: { id: disputeId },
                include: {
                    exchange: {
                        include: {
                            ...exchangeOriginSelect,
                            requester: { select: { id: true, name: true, heldHours: true } },
                            provider: { select: { id: true, name: true } },
                        },
                    },
                },
            });

            if (
                !dispute ||
                dispute.status !== DisputeStatus.OPEN ||
                dispute.exchange.status !== ExchangeStatus.DISPUTED
            ) {
                throw new Error('La disputa ya fue resuelta o no está abierta.');
            }

            const { exchange } = dispute;
            const hours = exchange.hoursAmount;

            if (exchange.requester.heldHours + 1e-6 < hours) {
                throw new Error(
                    'Saldo reservado inconsistente en el solicitante para resolver esta disputa.'
                );
            }

            // 1) Reclamar la disputa de forma atómica ANTES de mover horas. Si el admin
            //    envía el formulario dos veces (o dos admins a la vez), solo una
            //    transacción encuentra la disputa en OPEN; la otra aborta sin pagar.
            const claimed = await tx.dispute.updateMany({
                where: { id: dispute.id, status: DisputeStatus.OPEN },
                data: {
                    status: resolution,
                    resolutionNote,
                    resolvedById: admin.id,
                    resolvedAt: new Date(),
                },
            });
            if (claimed.count === 0) {
                throw new Error('La disputa ya fue resuelta por otra petición.');
            }

            // 2) Cerrar el intercambio de forma condicionada (debe seguir en DISPUTED)
            const closed = await transitionExchangeStatus(
                tx,
                exchange.id,
                [ExchangeStatus.DISPUTED],
                resolution === DisputeStatus.RESOLVED_REFUND
                    ? ExchangeStatus.CANCELLED
                    : ExchangeStatus.COMPLETED
            );
            if (!closed) {
                throw new Error('El intercambio ya no está en disputa.');
            }

            // 3) Mover las horas retenidas según la resolución
            let fundNote = '';
            if (resolution === DisputeStatus.RESOLVED_REFUND) {
                await tx.user.update({
                    where: { id: exchange.requesterId },
                    data: {
                        heldHours: { decrement: hours },
                        availableHours: { increment: hours },
                    },
                });

                await tx.transaction.create({
                    data: {
                        userId: exchange.requesterId,
                        exchangeId: exchange.id,
                        type: TransactionType.ESCROW_RELEASE,
                        amount: hours,
                        description: `Reembolso 100 % por disputa: ${getExchangeTitle(exchange)}`,
                    },
                });
            } else {
                // Liberación (todo) o reparto 50/50, conservando exactamente la masa monetaria
                const release = resolution === DisputeStatus.RESOLVED_RELEASE;
                const charged = release ? hours : Math.round(hours * 50) / 100;
                const requesterRefund = Math.round((hours - charged) * 100) / 100;

                // Plaza de taller: lo cobrado se reparte con el Fondo Comunitario
                // como al confirmar la asistencia (Hito 11.6)
                let providerShare = charged;
                let fundShare = 0;
                if (exchange.workshopId) {
                    const workshop = await tx.workshop.findUnique({
                        where: { id: exchange.workshopId },
                        select: { bookedCount: true },
                    });
                    const shares = computeWorkshopDisputeShares(hours, workshop?.bookedCount ?? 1, charged);
                    providerShare = shares.provider;
                    fundShare = shares.fund;
                    if (fundShare > 0) {
                        fundNote = ` Como es un taller, ${formatHours(providerShare)} son para el ponente y ${formatHours(fundShare)} van al Fondo Comunitario.`;
                    }
                }

                await tx.user.update({
                    where: { id: exchange.requesterId },
                    data: {
                        heldHours: { decrement: hours },
                        ...(requesterRefund > 0 ? { availableHours: { increment: requesterRefund } } : {}),
                    },
                });

                await tx.user.update({
                    where: { id: exchange.providerId },
                    data: { availableHours: { increment: providerShare } },
                });

                const title = getExchangeTitle(exchange);
                await tx.transaction.createMany({
                    data: [
                        ...(requesterRefund > 0
                            ? [
                                {
                                    userId: exchange.requesterId,
                                    exchangeId: exchange.id,
                                    type: TransactionType.ESCROW_RELEASE,
                                    amount: requesterRefund,
                                    description: `Devolución 50 % por disputa: ${title}`,
                                },
                            ]
                            : []),
                        {
                            userId: exchange.requesterId,
                            exchangeId: exchange.id,
                            type: TransactionType.EXPENSE,
                            amount: charged,
                            description: release
                                ? `Pago por resolución de disputa: ${title}`
                                : `Cargo 50 % por disputa: ${title}`,
                        },
                        {
                            userId: exchange.providerId,
                            exchangeId: exchange.id,
                            type: TransactionType.INCOME,
                            amount: providerShare,
                            description: release
                                ? `Cobro por resolución de disputa: ${title}`
                                : `Cobro 50 % por disputa: ${title}`,
                        },
                        ...(fundShare > 0
                            ? [
                                {
                                    userId: null,
                                    exchangeId: exchange.id,
                                    type: TransactionType.COMMUNITY_RESERVE,
                                    amount: fundShare,
                                    description: `Aportación al Fondo Comunitario del taller (disputa): ${title}`,
                                },
                            ]
                            : []),
                    ],
                });
            }

            const meta = RESOLUTION_LABELS[resolution];
            const summary = `${meta.summary}${fundNote}`;
            const body = resolutionNote ? `${summary} Nota: ${resolutionNote}` : summary;

            await createNotification(
                {
                    userId: exchange.requesterId,
                    type: NotificationType.DISPUTE_RESOLVED,
                    title: meta.title,
                    body,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            await createNotification(
                {
                    userId: exchange.providerId,
                    type: NotificationType.DISPUTE_RESOLVED,
                    title: meta.title,
                    body,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            return exchange.id;
        });
    } catch (err) {
        const message =
            err instanceof Error ? err.message : 'No se pudo resolver la disputa.';
        redirect(`/admin/disputes?error=${encodeURIComponent(message)}`);
    }

    revalidatePath('/', 'layout');
    revalidatePath('/admin/disputes');
    if (resolvedExchangeId) {
        revalidatePath(`/exchanges/${resolvedExchangeId}`);
    }
    redirect('/admin/disputes?resolved=1');
}
