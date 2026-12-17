import { NotificationType, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { scheduleTelegramDispatch } from '@/lib/telegram';

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface CreateNotificationInput {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    link?: string | null;
}

/**
 * Crea una notificación in-app para un usuario usando Prisma o un cliente transaccional.
 * Si tiene Telegram vinculado, también se le envía por allí (Hito 7.5).
 */
export async function createNotification(
    input: CreateNotificationInput,
    db: DbClient = prisma
) {
    const notification = await db.notification.create({
        data: {
            userId: input.userId,
            type: input.type,
            title: input.title,
            body: input.body,
            link: input.link ?? null,
        },
    });
    // Copia por Telegram (Hito 7.5), después de confirmar la transacción
    await scheduleTelegramDispatch(notification.id);
    return notification;
}
