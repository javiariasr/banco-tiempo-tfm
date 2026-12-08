'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    NotificationType,
    TransactionType,
} from '@prisma/client';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { computeWorkshopSplit, formatHours, hasStarted } from '@/lib/workshops';

// 1. El proveedor acepta la solicitud (pasa de PENDING a ACCEPTED)
export async function acceptExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const exchange = await prisma.exchange.findUnique({
        where: { id: exchangeId },
        include: {
            ...exchangeOriginSelect,
            provider: { select: { name: true } },
        },
    });

    if (
        !exchange ||
        exchange.providerId !== user.id ||
        exchange.status !== ExchangeStatus.PENDING
    ) {
        redirect('/exchanges');
    }

    await prisma.$transaction(async (tx) => {
        // Transición condicionada: falla si otra petición (cancelación, disputa) se adelantó
        const accepted = await transitionExchangeStatus(
            tx,
            exchangeId,
            [ExchangeStatus.PENDING],
            ExchangeStatus.ACCEPTED
        );
        if (!accepted) {
            throw new Error('La solicitud ya no está pendiente y no puede aceptarse.');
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

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}

// 2. El solicitante confirma que el servicio se realizó (pasa a COMPLETED y transfiere horas)
export async function completeExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await prisma.$transaction(async (tx) => {
        const exchange = await tx.exchange.findUnique({
            where: { id: exchangeId },
            include: {
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
            },
        });

        if (
            !exchange ||
            exchange.requesterId !== user.id ||
            (exchange.status !== ExchangeStatus.PENDING &&
                exchange.status !== ExchangeStatus.ACCEPTED)
        ) {
            throw new Error('No se puede completar este intercambio.');
        }

        // Reserva de taller: solo se confirma una vez celebrado, y el pago se reparte
        // entre el ponente y el Fondo Comunitario según las plazas reservadas (N),
        // que quedan congeladas al empezar el taller.
        let providerAmount = exchange.hoursAmount;
        let fundAmount = 0;
        if (exchange.workshopId) {
            const workshop = await tx.workshop.findUnique({
                where: { id: exchange.workshopId },
                select: { scheduledAt: true, bookedCount: true },
            });
            if (!workshop || !hasStarted(workshop.scheduledAt)) {
                throw new Error('Solo puedes confirmar tu asistencia cuando el taller haya empezado.');
            }
            const split = computeWorkshopSplit(exchange.hoursAmount, workshop.bookedCount);
            providerAmount = split.providerPerBooking;
            fundAmount = split.fundPerBooking;
        }

        // Marcar como COMPLETED de forma condicionada ANTES de mover horas: si una
        // cancelación o disputa concurrente cambió el estado, se aborta sin pagar.
        const completed = await transitionExchangeStatus(
            tx,
            exchangeId,
            [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED],
            ExchangeStatus.COMPLETED
        );
        if (!completed) {
            throw new Error('El intercambio cambió de estado y no puede completarse.');
        }

        // a) Liberar horas retenidas del solicitante
        await tx.user.update({
            where: { id: exchange.requesterId },
            data: { heldHours: { decrement: exchange.hoursAmount } },
        });

        // b) Acreditar horas disponibles al proveedor (en talleres, su parte)
        await tx.user.update({
            where: { id: exchange.providerId },
            data: { availableHours: { increment: providerAmount } },
        });

        // c) Registrar ambos asientos contables en el libro mayor
        await tx.transaction.createMany({
            data: [
                {
                    userId: exchange.requesterId,
                    exchangeId: exchange.id,
                    type: TransactionType.EXPENSE,
                    amount: exchange.hoursAmount,
                    description: `Pago completado por: ${getExchangeTitle(exchange)}`,
                },
                {
                    userId: exchange.providerId,
                    exchangeId: exchange.id,
                    type: TransactionType.INCOME,
                    amount: providerAmount,
                    description: `Cobro recibido por: ${getExchangeTitle(exchange)}`,
                },
                // Excedente del taller al Fondo Comunitario (asiento sin usuario)
                ...(fundAmount > 0
                    ? [
                        {
                            userId: null,
                            exchangeId: exchange.id,
                            type: TransactionType.COMMUNITY_RESERVE,
                            amount: fundAmount,
                            description: `Aportación al Fondo Comunitario del taller: ${getExchangeTitle(exchange)}`,
                        },
                    ]
                    : []),
            ],
        });

        // d) Notificar al proveedor del cobro acreditado
        await createNotification(
            {
                userId: exchange.providerId,
                type: NotificationType.EXCHANGE_COMPLETED,
                title: 'Intercambio completado',
                body: fundAmount > 0
                    ? `${exchange.requester.name} ha confirmado su asistencia a «${getExchangeTitle(exchange)}». Has recibido +${formatHours(providerAmount)} y ${formatHours(fundAmount)} han ido al Fondo Comunitario.`
                    : `${exchange.requester.name} ha confirmado «${getExchangeTitle(exchange)}». Has recibido +${formatHours(providerAmount)}.`,
                link: `/exchanges/${exchange.id}`,
            },
            tx
        );
    });

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}

// 3. Cancelación por cualquiera de las partes (pasa a CANCELLED y devuelve horas retenidas)
export async function cancelExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await prisma.$transaction(async (tx) => {
        const exchange = await tx.exchange.findUnique({
            where: { id: exchangeId },
            include: {
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
                provider: { select: { name: true } },
            },
        });

        if (
            !exchange ||
            (exchange.requesterId !== user.id && exchange.providerId !== user.id) ||
            (exchange.status !== ExchangeStatus.PENDING &&
                exchange.status !== ExchangeStatus.ACCEPTED)
        ) {
            throw new Error('No se puede cancelar este intercambio.');
        }

        // Reserva de taller: solo el asistente puede cancelarla, y solo antes de que
        // empiece (el ponente cancela el taller completo desde su ficha).
        if (exchange.workshopId) {
            const workshop = await tx.workshop.findUnique({
                where: { id: exchange.workshopId },
                select: { scheduledAt: true },
            });
            if (exchange.requesterId !== user.id) {
                throw new Error('Para cancelar una reserva de tu taller, cancela el taller completo desde su ficha.');
            }
            if (!workshop || hasStarted(workshop.scheduledAt)) {
                throw new Error('El taller ya ha empezado: la reserva no se puede cancelar. Si hubo un problema, abre una incidencia.');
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
            throw new Error('El intercambio cambió de estado y no puede cancelarse.');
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
                description: `Devolución Escrow por cancelación: ${getExchangeTitle(exchange)}`,
            },
        });

        // c) Notificar a la contraparte
        const isRequester = exchange.requesterId === user.id;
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

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}