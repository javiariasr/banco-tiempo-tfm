import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    NotificationType,
    TransactionType,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { hasStarted } from '@/lib/workshops';

/**
 * Aceptar y cancelar intercambios (Hito 7.5): la misma lógica para la web y
 * para los botones de Telegram. Lanza ExchangeActionError si algo no se puede.
 * `notAllowed`: no es tuyo o ya no está en el estado esperado (la web
 * redirige a /exchanges, como antes).
 */
export class ExchangeActionError extends Error {
    constructor(
        message: string,
        readonly kind: 'notAllowed' | 'conflict' = 'conflict'
    ) {
        super(message);
    }
}

/** El proveedor acepta la solicitud (PENDING → ACCEPTED) */
export async function acceptExchangeAs(userId: string, exchangeId: string): Promise<void> {
    const exchange = await prisma.exchange.findUnique({
        where: { id: exchangeId },
        include: {
            ...exchangeOriginSelect,
            provider: { select: { name: true } },
        },
    });

    if (!exchange || exchange.providerId !== userId) {
        throw new ExchangeActionError('No puedes aceptar esta solicitud.', 'notAllowed');
    }
    if (exchange.status !== ExchangeStatus.PENDING) {
        throw new ExchangeActionError('Esta solicitud ya no está pendiente.', 'notAllowed');
    }

    await prisma.$transaction(async (tx) => {
        // Transición condicionada: falla si otra petición (cancelación, disputa) se adelantó
        const accepted = await transitionExchangeStatus(tx, exchangeId, [ExchangeStatus.PENDING], ExchangeStatus.ACCEPTED);
        if (!accepted) {
            throw new ExchangeActionError('La solicitud ya no está pendiente y no puede aceptarse.');
        }

        await createNotification(
            {
                userId: exchange.requesterId,
                type: NotificationType.EXCHANGE_ACCEPTED,
                title: 'Solicitud aceptada',
                body: `${exchange.provider.name} ha aceptado tu solicitud para «${getExchangeTitle(exchange)}».`,
                link: `/exchanges/${exchangeId}`,
            },
            tx
        );
    });
}

/**
 * Cancelación por cualquiera de las partes (pasa a CANCELLED y devuelve las
 * horas retenidas). Con `rejectPendingOnly` (rechazar desde Telegram) solo
 * vale para quien presta el servicio y si la solicitud sigue pendiente.
 */
export async function cancelExchangeAs(
    userId: string,
    exchangeId: string,
    options: { rejectPendingOnly?: boolean } = {}
): Promise<void> {
    await prisma.$transaction(async (tx) => {
        const exchange = await tx.exchange.findUnique({
            where: { id: exchangeId },
            include: {
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
                provider: { select: { name: true } },
            },
        });

        // «Rechazar» desde Telegram: solo quien presta el servicio y solo si sigue pendiente
        if (options.rejectPendingOnly && exchange && exchange.providerId === userId && exchange.status !== ExchangeStatus.PENDING) {
            throw new ExchangeActionError('Esta solicitud ya no está pendiente.');
        }
        if (options.rejectPendingOnly && exchange?.providerId !== userId) {
            throw new ExchangeActionError('No puedes rechazar esta solicitud.');
        }

        if (
            !exchange ||
            (exchange.requesterId !== userId && exchange.providerId !== userId) ||
            (exchange.status !== ExchangeStatus.PENDING &&
                exchange.status !== ExchangeStatus.ACCEPTED)
        ) {
            throw new ExchangeActionError('No se puede cancelar este intercambio.');
        }

        // Reserva de taller: solo el asistente puede cancelarla, y solo antes de que
        // empiece (el ponente cancela el taller completo desde su ficha).
        if (exchange.workshopId) {
            const workshop = await tx.workshop.findUnique({
                where: { id: exchange.workshopId },
                select: { scheduledAt: true },
            });
            if (exchange.requesterId !== userId) {
                throw new ExchangeActionError('Para cancelar una reserva de tu taller, cancela el taller completo desde su ficha.');
            }
            if (!workshop || hasStarted(workshop.scheduledAt)) {
                throw new ExchangeActionError('El taller ya ha empezado: la reserva no se puede cancelar. Si hubo un problema, abre una incidencia.');
            }
        }

        // Marcar como CANCELLED de forma condicionada ANTES de devolver horas
        const cancelled = await transitionExchangeStatus(
            tx,
            exchangeId,
            [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED],
            ExchangeStatus.CANCELLED
        );
        if (!cancelled) {
            throw new ExchangeActionError('El intercambio cambió de estado y no puede cancelarse.');
        }

        // Reserva de taller cancelada: se libera la plaza
        if (exchange.workshopId) {
            await tx.workshop.updateMany({
                where: { id: exchange.workshopId, bookedCount: { gt: 0 } },
                data: { bookedCount: { decrement: 1 } },
            });
        }

        // Si el intercambio nació del tablón «Busco ayuda», la petición vuelve a
        // estar abierta y la oferta elegida queda retirada; el resto de ofertas
        // siguen PENDING para que el autor pueda elegir a otra persona.
        if (exchange.helpRequestId) {
            await tx.helpRequest.updateMany({
                where: { id: exchange.helpRequestId, status: HelpRequestStatus.MATCHED },
                data: { status: HelpRequestStatus.OPEN },
            });
            await tx.helpOffer.updateMany({
                where: {
                    requestId: exchange.helpRequestId,
                    helperId: exchange.providerId,
                    status: HelpOfferStatus.ACCEPTED,
                },
                data: { status: HelpOfferStatus.WITHDRAWN },
            });
        }

        // a) Devolver horas de heldHours a availableHours al solicitante
        await tx.user.update({
            where: { id: exchange.requesterId },
            data: {
                heldHours: { decrement: exchange.hoursAmount },
                availableHours: { increment: exchange.hoursAmount },
            },
        });

        // b) Registrar liberación Escrow en Transaction
        await tx.transaction.create({
            data: {
                userId: exchange.requesterId,
                exchangeId: exchange.id,
                type: TransactionType.ESCROW_RELEASE,
                amount: exchange.hoursAmount,
                description: `Devolución por cancelación: ${getExchangeTitle(exchange)}`,
            },
        });

        // c) Notificar a la contraparte
        const isRequester = exchange.requesterId === userId;
        const recipientId = isRequester ? exchange.providerId : exchange.requesterId;
        const actorName = isRequester ? exchange.requester.name : exchange.provider.name;

        await createNotification(
            {
                userId: recipientId,
                type: NotificationType.EXCHANGE_CANCELLED,
                title: 'Intercambio cancelado',
                body: `${actorName} ha cancelado el intercambio «${getExchangeTitle(exchange)}».`,
                link: `/exchanges/${exchange.id}`,
            },
            tx
        );
    });

}
