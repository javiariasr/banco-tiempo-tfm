import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    NotificationType,
    Prisma,
    ServiceStatus,
    TransactionType,
    UserRole,
    WorkshopStatus,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Borrado de cuenta a petición de su titular (Hito 6.4, art. 17 RGPD).
 *
 * Decisión del proyecto: el borrado **no puede afectar al libro mayor**. Los
 * asientos (Transaction) y los intercambios (Exchange) se conservan tal cual,
 * porque son la contabilidad común y afectan al saldo de otras personas; lo
 * que se elimina o anonimiza es todo dato que identifique a la persona:
 *
 * - Cuenta: nombre → «Usuario eliminado», correo → dirección inservible,
 *   biografía y afiliación vacías, `isAnonymized = true`.
 * - Notificaciones propias y certificados (Hito 6.2): se borran. En las
 *   notificaciones de otras personas que hablan de
 *   sus intercambios o anuncios, su nombre se sustituye.
 * - Mensajes, notas de solicitud, mensajes de oferta, detalles de denuncias y
 *   motivos de disputa que escribió: se vacía el texto.
 * - Anuncios: se conserva el título (aparece en el historial de la otra parte),
 *   se retira la descripción y dejan de estar visibles (pausados o cerrados).
 * - Reseñas que escribió: se conservan (son la reputación de quien las
 *   recibió) y aparecen como de «Usuario eliminado».
 *
 * El usuario de Supabase Auth se borra aparte (no es parte de esta base de
 * datos): ver la acción `deleteMyAccount`.
 */
export const ANONYMIZED_NAME = 'Usuario eliminado';
const REMOVED_TEXT = '[eliminado por borrado de cuenta]';
const REMOVED_DESCRIPTION = 'Contenido retirado: la cuenta de su autor se ha eliminado.';

export function anonymizedEmail(userId: string): string {
    // `.invalid` es un dominio reservado (RFC 2606): nunca recibirá correo
    return `eliminado-${userId}@anon.invalid`;
}

export interface DeletionBlockers {
    isAdmin: boolean;
    activeExchanges: number;
    upcomingWorkshops: number;
}

export function canDelete(blockers: DeletionBlockers): boolean {
    return !blockers.isAdmin && blockers.activeExchanges === 0 && blockers.upcomingWorkshops === 0;
}

/**
 * Qué impide borrar la cuenta ahora mismo. Con algo en curso habría horas
 * reservadas sin resolver (propias o de otra persona), así que primero hay que
 * cerrarlo. Las cuentas de administración no se borran desde aquí.
 */
export async function getDeletionBlockers(
    userId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<DeletionBlockers> {
    const [user, activeExchanges, upcomingWorkshops] = await Promise.all([
        db.user.findUnique({ where: { id: userId }, select: { role: true } }),
        db.exchange.count({
            where: {
                status: { in: [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED, ExchangeStatus.DISPUTED] },
                OR: [{ requesterId: userId }, { providerId: userId }],
            },
        }),
        db.workshop.count({
            where: { providerId: userId, status: WorkshopStatus.OPEN, scheduledAt: { gt: new Date() } },
        }),
    ]);

    return { isAdmin: user?.role === UserRole.ADMIN, activeExchanges, upcomingWorkshops };
}

export class AccountDeletionBlockedError extends Error {}

/** Anonimiza la cuenta en una sola transacción. No toca Transaction ni Exchange (salvo las notas). */
export async function anonymizeAccount(userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
            where: { id: userId },
            select: { name: true, isAnonymized: true },
        });
        if (!user || user.isAnonymized) return;

        // Se vuelve a comprobar dentro de la transacción: entre la pantalla y el
        // envío alguien podría haber solicitado uno de sus servicios.
        if (!canDelete(await getDeletionBlockers(userId, tx))) {
            throw new AccountDeletionBlockedError('La cuenta tiene actividad en curso.');
        }

        // 1. Su nombre en las notificaciones de otras personas sobre su actividad
        const [exchanges, services, helpRequests, workshops, offers, sentTransfers] = await Promise.all([
            tx.exchange.findMany({
                where: { OR: [{ requesterId: userId }, { providerId: userId }] },
                select: { id: true },
            }),
            tx.service.findMany({ where: { providerId: userId }, select: { id: true } }),
            tx.helpRequest.findMany({ where: { requesterId: userId }, select: { id: true } }),
            tx.workshop.findMany({ where: { providerId: userId }, select: { id: true } }),
            // Peticiones de otras personas en las que se ofreció a ayudar
            tx.helpOffer.findMany({ where: { helperId: userId }, select: { requestId: true } }),
            // Motivos de sus envíos de horas, que también aparecen en el aviso de quien las recibió
            tx.transaction.findMany({
                where: { userId, type: TransactionType.PEER_TRANSFER_OUT },
                select: { description: true },
            }),
        ]);
        const links = [
            ...exchanges.map((e) => `/exchanges/${e.id}`),
            ...services.map((s) => `/services/${s.id}`),
            ...helpRequests.map((r) => `/help-requests/${r.id}`),
            ...workshops.map((w) => `/workshops/${w.id}`),
            ...offers.map((o) => `/help-requests/${o.requestId}`),
            // Aviso «te ha transferido horas» (Hito 7.6), que enlaza a su perfil
            `/users/${userId}`,
        ];
        const sentReasons = sentTransfers
            .map((t) => t.description)
            .filter((d): d is string => Boolean(d && d.trim()));
        if (links.length > 0 && user.name.trim().length > 0) {
            const mentions = await tx.notification.findMany({
                where: {
                    userId: { not: userId },
                    link: { in: links },
                    OR: [{ title: { contains: user.name } }, { body: { contains: user.name } }],
                },
                select: { id: true, type: true, title: true, body: true },
            });
            for (const n of mentions) {
                // Algunos avisos copian lo que escribió: el principio de un mensaje
                // del chat o el motivo de una transferencia (Hito 9.5)
                let body = n.body.replaceAll(user.name, ANONYMIZED_NAME);
                if (n.type === NotificationType.NEW_MESSAGE) body = REMOVED_TEXT;
                if (n.type === NotificationType.HOURS_RECEIVED) {
                    for (const reason of sentReasons) body = body.replaceAll(reason, REMOVED_TEXT);
                }
                await tx.notification.update({
                    where: { id: n.id },
                    data: { title: n.title.replaceAll(user.name, ANONYMIZED_NAME), body },
                });
            }
        }

        // 2. Sus notificaciones (solo le servían a él) y sus certificados: son
        //    datos personales, no contabilidad; su verificación deja de funcionar
        await tx.notification.deleteMany({ where: { userId } });
        await tx.competencyCertificate.deleteMany({ where: { userId } });
        // Usos recientes de las acciones con límite (Hito 11.5): ya no hacen falta
        await tx.rateLimitEvent.deleteMany({ where: { userId } });

        // 3. Textos que escribió
        await tx.message.updateMany({ where: { senderId: userId }, data: { content: REMOVED_TEXT } });
        await tx.exchange.updateMany({ where: { requesterId: userId, notes: { not: null } }, data: { notes: null } });
        await tx.helpOffer.updateMany({ where: { helperId: userId }, data: { message: null } });
        await tx.helpOffer.updateMany({
            where: { helperId: userId, status: HelpOfferStatus.PENDING },
            data: { status: HelpOfferStatus.WITHDRAWN },
        });
        await tx.report.updateMany({ where: { reporterId: userId }, data: { details: null } });
        await tx.dispute.updateMany({ where: { openedById: userId }, data: { reason: REMOVED_TEXT } });
        // Motivos que escribió en sus transferencias de horas (Hito 7.6): su asiento
        // de salida y el espejo de entrada de quien las recibió. Importes intactos.
        await tx.transaction.updateMany({
            where: {
                OR: [
                    { userId, type: TransactionType.PEER_TRANSFER_OUT },
                    { counterpartId: userId, type: TransactionType.PEER_TRANSFER_IN },
                ],
            },
            data: { description: REMOVED_TEXT },
        });

        // 4. Anuncios: fuera del catálogo y sin descripción (el título se queda en el historial)
        await tx.service.updateMany({
            where: { providerId: userId, status: ServiceStatus.ACTIVE },
            data: { status: ServiceStatus.PAUSED },
        });
        await tx.service.updateMany({ where: { providerId: userId }, data: { description: REMOVED_DESCRIPTION } });
        await tx.helpRequest.updateMany({
            where: { requesterId: userId, status: HelpRequestStatus.OPEN },
            data: { status: HelpRequestStatus.CLOSED },
        });
        await tx.helpRequest.updateMany({ where: { requesterId: userId }, data: { description: REMOVED_DESCRIPTION } });
        await tx.workshop.updateMany({ where: { providerId: userId }, data: { description: REMOVED_DESCRIPTION } });

        // 5. La cuenta. Saldo, valoraciones y asientos se conservan (contabilidad común)
        await tx.user.update({
            where: { id: userId },
            data: {
                name: ANONYMIZED_NAME,
                email: anonymizedEmail(userId),
                bio: null,
                universityOrArea: null,
                universityId: null,
                campusCenterId: null,
                availableTodayUntil: null,
                // Telegram (Hito 7.5)
                telegramChatId: null,
                telegramLinkTokenHash: null,
                telegramLinkExpires: null,
                telegramNotifyEvents: false,
                telegramWeeklyDigest: false,
                telegramQuietStartHour: null,
                telegramQuietEndHour: null,
                isAnonymized: true,
            },
        });
    });
}
