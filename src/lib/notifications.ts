import { NotificationType, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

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
 */
export async function createNotification(
    input: CreateNotificationInput,
    db: DbClient = prisma
) {
    return db.notification.create({
        data: {
            userId: input.userId,
            type: input.type,
            title: input.title,
            body: input.body,
            link: input.link ?? null,
        },
    });
}
