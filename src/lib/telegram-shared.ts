/**
 * Avisos por Telegram (Hito 7.5): reglas comunes al servidor y al navegador
 * (sin acceso a la base de datos).
 */
export const TELEGRAM_LINK_MINUTES = 30;
export const QUIET_MAX_HOURS = 12;
export const QUIET_TOO_LONG_MESSAGE = 'El margen de horas quietas no puede superar las 12 horas seguidas.';

/**
 * Duración en horas de la franja de silencio. 0 si empieza y acaba a la misma
 * hora (no válida). Si cruza la medianoche: 22 → 8 = 10 h.
 */
export function calculateQuietDurationHours(startHour: number, endHour: number): number {
    if (startHour === endHour) return 0;
    if (startHour < endHour) return endHour - startHour;
    return 24 - startHour + endHour;
}

export type QuietHoursCheck = { ok: true } | { ok: false; error: string };

/** Valida una franja: horas enteras de 0 a 23 y entre 1 y 12 horas de duración */
export function validateQuietHours(startHour: number, endHour: number): QuietHoursCheck {
    const valid = (h: number) => Number.isInteger(h) && h >= 0 && h <= 23;
    if (!valid(startHour) || !valid(endHour)) return { ok: false, error: 'Elige horas entre las 00:00 y las 23:00.' };
    const duration = calculateQuietDurationHours(startHour, endHour);
    if (duration < 1) return { ok: false, error: 'La hora de inicio y la de fin no pueden ser la misma.' };
    if (duration > QUIET_MAX_HOURS) return { ok: false, error: QUIET_TOO_LONG_MESSAGE };
    return { ok: true };
}

/** Hora actual (0..23) en Madrid */
export function madridHour(now: Date): number {
    return Number(
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(now)
    );
}

/**
 * ¿Está `now` dentro de la franja de silencio (hora de Madrid)? El inicio se
 * incluye y el fin no: de 22 a 8, las 22:00 ya es silencio y las 8:00 ya no.
 */
export function isWithinQuietHours(now: Date, startHour?: number | null, endHour?: number | null): boolean {
    if (startHour == null || endHour == null || startHour === endHour) return false;
    const h = madridHour(now);
    return startHour < endHour ? h >= startHour && h < endHour : h >= startHour || h < endHour;
}

export function formatHourLabel(hour: number): string {
    return `${String(hour).padStart(2, '0')}:00`;
}
