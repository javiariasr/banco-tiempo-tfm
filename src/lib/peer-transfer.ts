import { ExchangeStatus, NotificationType, Prisma, TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { formatHours } from '@/lib/format';
import { EPSILON, TRANSFER_DAILY_LIMIT, TRANSFER_MIN } from '@/lib/peer-transfer-shared';

/**
 * Transferencias de horas entre compañeros (Hito 7.6).
 *
 * Reglas:
 * - De 0,5 h a 3 h por envío, en tramos de 0,5 h, con un motivo de 5 a 140 caracteres.
 * - Quien envía tiene que haber completado al menos un intercambio o taller
 *   (frena las cuentas creadas solo para pasar el bono de bienvenida).
 * - Como mucho 3 h enviadas en 24 horas.
 * - Nunca a uno mismo ni a cuentas borradas.
 *
 * Libro mayor: dos asientos espejo, los dos con importe positivo (el tipo da
 * el signo, como el resto de asientos): PEER_TRANSFER_OUT para quien envía y
 * PEER_TRANSFER_IN para quien recibe. Las horas solo cambian de manos, así que
 * se mantiene «emitidas = en circulación + reservadas + fondo».
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export class TransferError extends Error {}

type DbClient = Prisma.TransactionClient | typeof prisma;

async function hasCompletedActivity(userId: string, db: DbClient): Promise<boolean> {
    const count = await db.exchange.count({
        where: {
            status: ExchangeStatus.COMPLETED,
            OR: [{ requesterId: userId }, { providerId: userId }],
        },
    });
    return count > 0;
}

async function sentInLast24h(userId: string, db: DbClient): Promise<number> {
    const result = await db.transaction.aggregate({
        where: {
            userId,
            type: TransactionType.PEER_TRANSFER_OUT,
            createdAt: { gte: new Date(Date.now() - DAY_MS) },
        },
        _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
}

export interface TransferEligibility {
    canSend: boolean;
    /** Por qué no puede enviar, si no puede */
    reason?: string;
    availableHours: number;
    /** Lo que aún puede enviar hoy (límite de 24 h y saldo) */
    remainingToday: number;
}

/** Lo que la interfaz necesita saber antes de mostrar el formulario. Solo lectura. */
export async function getTransferEligibility(senderId: string): Promise<TransferEligibility> {
    const [sender, completed, sent] = await Promise.all([
        prisma.user.findUnique({ where: { id: senderId }, select: { availableHours: true, isAnonymized: true } }),
        hasCompletedActivity(senderId, prisma),
        sentInLast24h(senderId, prisma),
    ]);
    const availableHours = sender?.availableHours ?? 0;
    const remainingToday = Math.max(0, Math.min(TRANSFER_DAILY_LIMIT - sent, availableHours));

    if (!sender || sender.isAnonymized) {
        return { canSend: false, reason: 'Tu cuenta no puede enviar horas.', availableHours, remainingToday: 0 };
    }
    if (!completed) {
        return {
            canSend: false,
            reason: 'Podrás transferir horas cuando completes tu primer intercambio o taller.',
            availableHours,
            remainingToday,
        };
    }
    if (TRANSFER_DAILY_LIMIT - sent < TRANSFER_MIN - EPSILON) {
        return {
            canSend: false,
            reason: `Ya has enviado ${formatHours(sent)} en las últimas 24 horas, el máximo permitido.`,
            availableHours,
            remainingToday: 0,
        };
    }
    if (availableHours < TRANSFER_MIN - EPSILON) {
        return {
            canSend: false,
            reason: `Necesitas al menos ${formatHours(TRANSFER_MIN)} disponibles para transferir.`,
            availableHours,
            remainingToday: 0,
        };
    }
    return { canSend: true, availableHours, remainingToday };
}

/**
 * Ejecuta la transferencia en una única transacción. Bloquea la fila de quien
 * envía (SELECT … FOR UPDATE) para que dos envíos simultáneos no se salten el
 * límite diario ni dejen el saldo en negativo. Lanza TransferError con un
 * mensaje para la persona si alguna regla no se cumple.
 */
export async function transferHours(input: {
    senderId: string;
    recipientId: string;
    amount: number;
    reason: string;
}): Promise<void> {
    const { senderId, recipientId, amount, reason } = input;
    if (senderId === recipientId) throw new TransferError('No puedes transferirte horas a ti mismo.');

    await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${senderId} FOR UPDATE`;

        const [sender, recipient] = await Promise.all([
            tx.user.findUnique({ where: { id: senderId }, select: { name: true, isAnonymized: true, availableHours: true } }),
            tx.user.findUnique({ where: { id: recipientId }, select: { isAnonymized: true } }),
        ]);
        if (!sender || sender.isAnonymized) throw new TransferError('Tu cuenta no puede enviar horas.');
        if (!recipient || recipient.isAnonymized) throw new TransferError('Esta persona ya no puede recibir horas.');

        if (!(await hasCompletedActivity(senderId, tx))) {
            throw new TransferError('Podrás transferir horas cuando completes tu primer intercambio o taller.');
        }

        const sent = await sentInLast24h(senderId, tx);
        const left = TRANSFER_DAILY_LIMIT - sent;
        if (amount > left + EPSILON) {
            throw new TransferError(
                left < TRANSFER_MIN - EPSILON
                    ? `Ya has enviado ${formatHours(sent)} en las últimas 24 horas, el máximo permitido.`
                    : `Ya has enviado ${formatHours(sent)} en las últimas 24 horas; puedes enviar como mucho ${formatHours(left)} más.`
            );
        }

        // Descuento condicionado al saldo: si no llega, no se toca nada
        const debited = await tx.user.updateMany({
            where: { id: senderId, availableHours: { gte: amount } },
            data: { availableHours: { decrement: amount } },
        });
        if (debited.count !== 1) {
            throw new TransferError(`No tienes saldo suficiente: tienes ${formatHours(sender.availableHours)} disponibles.`);
        }
        await tx.user.update({ where: { id: recipientId }, data: { availableHours: { increment: amount } } });

        await tx.transaction.create({
            data: { userId: senderId, counterpartId: recipientId, type: TransactionType.PEER_TRANSFER_OUT, amount, description: reason },
        });
        await tx.transaction.create({
            data: { userId: recipientId, counterpartId: senderId, type: TransactionType.PEER_TRANSFER_IN, amount, description: reason },
        });

        await createNotification(
            {
                userId: recipientId,
                type: NotificationType.HOURS_RECEIVED,
                title: `${sender.name} te ha transferido ${formatHours(amount)}`,
                body: `Motivo: «${reason}». Ya están en tu saldo disponible.`,
                link: `/users/${senderId}`,
            },
            tx
        );
    });
}
