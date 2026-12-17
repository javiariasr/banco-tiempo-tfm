import { ExchangeStatus } from '@prisma/client';

/*
 * Decisión de diseño (Hito 3): una solicitud PENDING que supera las 72 h NO caduca.
 * Se mantiene la retención Escrow y solo se muestra un aviso y se envía un
 * recordatorio único (ver /api/cron/remind-pending-exchanges). La cancelación
 * queda siempre en manos de las partes.
 */

export const PENDING_REMINDER_HOURS = 72;
export const PENDING_REMINDER_MS = PENDING_REMINDER_HOURS * 60 * 60 * 1000;

/**
 * Formatea el tiempo transcurrido desde la creación de una solicitud pendiente.
 */
export function formatPendingElapsed(createdAt: Date, nowMs: number): string {
    const totalHours = Math.max(
        0,
        Math.floor((nowMs - createdAt.getTime()) / (60 * 60 * 1000))
    );
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;

    if (days >= 1) {
        return remHours > 0 ? `${days} d y ${remHours} h` : `${days} días`;
    }
    return `${totalHours} h`;
}

/**
 * Calcula en un único punto si un intercambio PENDING supera las 72h y su duración formateada.
 */
export function getPendingReminderInfo(
    status: ExchangeStatus,
    createdAt: Date,
    nowMs: number = Date.now()
): { isOver72h: boolean; elapsedLabel: string } {
    if (status !== ExchangeStatus.PENDING) {
        return { isOver72h: false, elapsedLabel: '' };
    }

    const isOver72h = nowMs - createdAt.getTime() >= PENDING_REMINDER_MS;
    return {
        isOver72h,
        elapsedLabel: isOver72h ? formatPendingElapsed(createdAt, nowMs) : '',
    };
}
