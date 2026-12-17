/**
 * «Disponible hoy» (Hito 7.3): cálculo de hasta cuándo dura.
 *
 * Al activarlo dura hasta las 23:59:59 (hora de Madrid) o 6 horas, lo que
 * llegue antes, para que nadie se quede marcado por olvido. No hace falta
 * ningún proceso que lo apague: se considera activo solo mientras la hora
 * guardada es posterior a la actual. Sin Prisma: se usa también en el navegador.
 */

export const AVAILABLE_TODAY_MAX_HOURS = 6;
const TIME_ZONE = 'Europe/Madrid';

/** Hora, minuto, segundo y milisegundo de `date` en Madrid */
function madridClock(date: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return { h: get('hour'), m: get('minute'), s: get('second'), ms: date.getMilliseconds() };
}

/** Hasta cuándo dura «Disponible hoy» si se activa en `now` */
export function computeAvailableTodayUntil(now: Date = new Date()): Date {
    const { h, m, s, ms } = madridClock(now);
    const msToEndOfDay = ((23 - h) * 3600 + (59 - m) * 60 + (59 - s)) * 1000 + (999 - ms);
    const endOfDay = now.getTime() + msToEndOfDay;
    const capped = now.getTime() + AVAILABLE_TODAY_MAX_HOURS * 3600 * 1000;
    return new Date(Math.min(endOfDay, capped));
}

export function isAvailableToday(until: Date | string | null | undefined, now: Date = new Date()): boolean {
    if (!until) return false;
    return new Date(until).getTime() > now.getTime();
}

/** «16:00» en hora de Madrid. Pasado el final del día se muestra «23:59» */
export function formatAvailableUntil(until: Date | string): string {
    return new Intl.DateTimeFormat('es-ES', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(
        new Date(until)
    );
}

/** Texto de la etiqueta: «Disponible hoy hasta las 16:00», o null si no lo está */
export function availableTodayLabel(until: Date | string | null | undefined, now: Date = new Date()): string | null {
    if (!until || !isAvailableToday(until, now)) return null;
    const time = formatAvailableUntil(until);
    return `Disponible hoy hasta ${time.startsWith('01:') ? 'la' : 'las'} ${time}`;
}
