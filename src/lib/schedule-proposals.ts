import { ExchangeStatus, MessageType, NotificationType, Prisma, ScheduleProposalStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { formatSlot, isSlotOpen, parseProposalSlots, proposalSummary } from '@/lib/schedule-proposal-shared';

/**
 * Propuesta rápida de horario en el chat (Hito 7.2). Lanza ProposalError con
 * un mensaje para la persona si alguna regla no se cumple.
 */
export class ProposalError extends Error {}

const ACTIVE = [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED];

type Tx = Prisma.TransactionClient;

/** Bloquea el intercambio para que dos acciones a la vez no se pisen */
async function lockExchange(tx: Tx, exchangeId: string) {
    await tx.$queryRaw`SELECT id FROM "Exchange" WHERE id = ${exchangeId} FOR UPDATE`;
    const exchange = await tx.exchange.findUnique({
        where: { id: exchangeId },
        select: {
            status: true,
            requesterId: true,
            providerId: true,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
            ...exchangeOriginSelect,
        },
    });
    if (!exchange) throw new ProposalError('El intercambio no existe.');
    return exchange;
}

/** Deja sin efecto la propuesta pendiente del intercambio, si la hay */
export async function supersedePendingProposals(tx: Tx, exchangeId: string) {
    await tx.message.updateMany({
        where: { exchangeId, type: MessageType.SCHEDULE_PROPOSAL, proposalStatus: ScheduleProposalStatus.PENDING },
        data: { proposalStatus: ScheduleProposalStatus.SUPERSEDED },
    });
}

export async function proposeScheduleSlots(params: { exchangeId: string; userId: string; slots: unknown[] }) {
    const parsed = parseProposalSlots(params.slots);
    if ('error' in parsed) throw new ProposalError(parsed.error);
    const { slots } = parsed;

    await prisma.$transaction(async (tx) => {
        const exchange = await lockExchange(tx, params.exchangeId);
        const isRequester = exchange.requesterId === params.userId;
        if (!isRequester && exchange.providerId !== params.userId) {
            throw new ProposalError('No participas en este intercambio.');
        }
        if (!ACTIVE.includes(exchange.status as (typeof ACTIVE)[number])) {
            throw new ProposalError('Este intercambio ya no está activo.');
        }
        if (exchange.workshop) {
            throw new ProposalError('En las reservas de taller la fecha la fija el taller.');
        }

        await supersedePendingProposals(tx, params.exchangeId);
        await tx.message.create({
            data: {
                exchangeId: params.exchangeId,
                senderId: params.userId,
                type: MessageType.SCHEDULE_PROPOSAL,
                content: proposalSummary(slots),
                proposedSlots: slots,
                proposalStatus: ScheduleProposalStatus.PENDING,
            },
        });

        const senderName = isRequester ? exchange.requester.name : exchange.provider.name;
        await createNotification(
            {
                userId: isRequester ? exchange.providerId : exchange.requesterId,
                type: NotificationType.SCHEDULE_PROPOSED,
                title: `${senderName} te propone horario`,
                body: `${slots.length === 1 ? '1 hueco' : `${slots.length} huecos`} para «${getExchangeTitle(exchange)}». Elige el que te venga bien.`,
                link: `/exchanges/${params.exchangeId}`,
            },
            tx
        );
    });
}

/** Carga la propuesta y comprueba que quien responde es la otra persona */
async function loadProposalForAnswer(tx: Tx, messageId: string, userId: string) {
    const message = await tx.message.findUnique({
        where: { id: messageId },
        select: { exchangeId: true, senderId: true, type: true, proposedSlots: true, proposalStatus: true },
    });
    if (!message || message.type !== MessageType.SCHEDULE_PROPOSAL) throw new ProposalError('La propuesta no existe.');

    const exchange = await lockExchange(tx, message.exchangeId);
    if (exchange.requesterId !== userId && exchange.providerId !== userId) {
        throw new ProposalError('No participas en este intercambio.');
    }
    if (message.senderId === userId) throw new ProposalError('No puedes responder a tu propia propuesta.');
    if (!ACTIVE.includes(exchange.status as (typeof ACTIVE)[number])) {
        throw new ProposalError('Este intercambio ya no está activo.');
    }

    // Se relee tras el bloqueo: otra respuesta pudo llegar a la vez
    const fresh = await tx.message.findUnique({ where: { id: messageId }, select: { proposalStatus: true } });
    if (fresh?.proposalStatus !== ScheduleProposalStatus.PENDING) {
        throw new ProposalError('Esta propuesta ya no está pendiente.');
    }

    const isRequester = exchange.requesterId === userId;
    return {
        message,
        exchange,
        responderName: isRequester ? exchange.requester.name : exchange.provider.name,
    };
}

export async function acceptScheduleSlot(params: { messageId: string; userId: string; slotIso: string }): Promise<string> {
    const chosen = new Date(params.slotIso);
    if (Number.isNaN(chosen.getTime())) throw new ProposalError('El hueco no es válido.');

    return prisma.$transaction(async (tx) => {
        const { message, exchange, responderName } = await loadProposalForAnswer(tx, params.messageId, params.userId);
        const slot = message.proposedSlots.find((s) => s.getTime() === chosen.getTime());
        if (!slot) throw new ProposalError('Ese hueco no está en la propuesta.');
        if (!isSlotOpen(slot)) throw new ProposalError('Ese hueco ya ha pasado. Elige otro o pide una propuesta nueva.');

        await tx.message.update({
            where: { id: params.messageId },
            data: { proposalStatus: ScheduleProposalStatus.ACCEPTED, selectedSlot: slot },
        });
        await tx.exchange.update({ where: { id: message.exchangeId }, data: { scheduledAt: slot } });

        await createNotification(
            {
                userId: message.senderId,
                type: NotificationType.EXCHANGE_SCHEDULED,
                title: 'Horario aceptado',
                body: `${responderName} ha elegido ${formatSlot(slot)} para «${getExchangeTitle(exchange)}».`,
                link: `/exchanges/${message.exchangeId}`,
            },
            tx
        );
        return message.exchangeId;
    });
}

export async function declineScheduleProposal(params: { messageId: string; userId: string }): Promise<string> {
    return prisma.$transaction(async (tx) => {
        const { message, exchange, responderName } = await loadProposalForAnswer(tx, params.messageId, params.userId);

        await tx.message.update({
            where: { id: params.messageId },
            data: { proposalStatus: ScheduleProposalStatus.DECLINED },
        });

        await createNotification(
            {
                userId: message.senderId,
                type: NotificationType.SCHEDULE_DECLINED,
                title: 'Ningún hueco le va bien',
                body: `A ${responderName} no le va ningún hueco para «${getExchangeTitle(exchange)}». Propón otros o escribidle en el chat.`,
                link: `/exchanges/${message.exchangeId}`,
            },
            tx
        );
        return message.exchangeId;
    });
}
