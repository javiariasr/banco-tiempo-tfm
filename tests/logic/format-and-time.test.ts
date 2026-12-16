import { describe, expect, it } from 'vitest';
import { formatHours, formatHoursLong, formatNumber, formatRating } from '@/lib/format';
import {
    QUIET_TOO_LONG_MESSAGE,
    calculateQuietDurationHours,
    formatHourLabel,
    isWithinQuietHours,
    madridHour,
    validateQuietHours,
} from '@/lib/telegram-shared';
import {
    availableTodayLabel,
    computeAvailableTodayUntil,
    isAvailableToday,
} from '@/lib/available-today';

describe('Formato de cifras y horas', () => {
    it('usa coma decimal y como mucho dos decimales', () => {
        expect(formatNumber(2)).toBe('2');
        expect(formatNumber(1.5)).toBe('1,5');
        expect(formatNumber(0.336)).toBe('0,34');
        expect(formatNumber(12345.5)).toBe('12.345,5');
    });

    it('escribe las horas como «1,5 h» y en frases como «1 hora» o «1,5 horas»', () => {
        expect(formatHours(1.5)).toBe('1,5 h');
        expect(formatHours(1)).toBe('1 h');
        expect(formatHoursLong(1)).toBe('1 hora');
        expect(formatHoursLong(0.5)).toBe('0,5 horas');
        expect(formatHoursLong(2)).toBe('2 horas');
    });

    it('muestra las valoraciones con un decimal', () => {
        expect(formatRating(5)).toBe('5,0');
        expect(formatRating(4.75)).toBe('4,8');
        expect(formatRating(4.333)).toBe('4,3');
    });
});

describe('Horas de silencio de Telegram', () => {
    it('calcula la duración, también cuando cruza la medianoche', () => {
        expect(calculateQuietDurationHours(22, 8)).toBe(10);
        expect(calculateQuietDurationHours(13, 15)).toBe(2);
        expect(calculateQuietDurationHours(23, 0)).toBe(1);
        expect(calculateQuietDurationHours(9, 9)).toBe(0);
    });

    it('acepta franjas de 1 a 12 horas con horas enteras', () => {
        expect(validateQuietHours(22, 8)).toEqual({ ok: true });
        expect(validateQuietHours(20, 8)).toEqual({ ok: true });
        expect(validateQuietHours(23, 0)).toEqual({ ok: true });
    });

    it('rechaza horas fuera de rango, iguales o franjas de más de 12 horas', () => {
        expect(validateQuietHours(24, 8)).toEqual({ ok: false, error: 'Elige horas entre las 00:00 y las 23:00.' });
        expect(validateQuietHours(-1, 8).ok).toBe(false);
        expect(validateQuietHours(22.5, 8).ok).toBe(false);
        expect(validateQuietHours(9, 9)).toEqual({
            ok: false,
            error: 'La hora de inicio y la de fin no pueden ser la misma.',
        });
        expect(validateQuietHours(19, 8)).toEqual({ ok: false, error: QUIET_TOO_LONG_MESSAGE });
    });

    it('usa la hora de Madrid, en invierno y en verano', () => {
        expect(madridHour(new Date('2026-12-16T21:00:00Z'))).toBe(22); // UTC+1
        expect(madridHour(new Date('2026-07-01T20:00:00Z'))).toBe(22); // UTC+2
    });

    it('incluye la hora de inicio y excluye la de fin', () => {
        // Franja de 22 a 8 en diciembre (Madrid = UTC+1)
        const at = (iso: string) => isWithinQuietHours(new Date(iso), 22, 8);
        expect(at('2026-12-16T20:59:00Z')).toBe(false); // 21:59
        expect(at('2026-12-16T21:00:00Z')).toBe(true); // 22:00
        expect(at('2026-12-16T23:30:00Z')).toBe(true); // 00:30
        expect(at('2026-12-17T06:59:00Z')).toBe(true); // 07:59
        expect(at('2026-12-17T07:00:00Z')).toBe(false); // 08:00
    });

    it('funciona con franjas que no cruzan la medianoche', () => {
        expect(isWithinQuietHours(new Date('2026-12-16T13:00:00Z'), 14, 16)).toBe(true); // 14:00
        expect(isWithinQuietHours(new Date('2026-12-16T15:00:00Z'), 14, 16)).toBe(false); // 16:00
    });

    it('sin franja configurada nunca hay silencio', () => {
        const now = new Date('2026-12-16T23:00:00Z');
        expect(isWithinQuietHours(now, null, null)).toBe(false);
        expect(isWithinQuietHours(now, 22, undefined)).toBe(false);
        expect(isWithinQuietHours(now, 5, 5)).toBe(false);
    });

    it('escribe la hora con dos cifras', () => {
        expect(formatHourLabel(8)).toBe('08:00');
        expect(formatHourLabel(22)).toBe('22:00');
    });
});

describe('«Disponible hoy»', () => {
    it('dura 6 horas si el día no acaba antes', () => {
        const now = new Date('2026-12-16T09:00:00Z'); // 10:00 en Madrid
        expect(computeAvailableTodayUntil(now).toISOString()).toBe('2026-12-16T15:00:00.000Z');
    });

    it('acaba a las 23:59:59 de Madrid si llega antes que las 6 horas', () => {
        const now = new Date('2026-12-16T20:00:00Z'); // 21:00 en Madrid
        const until = computeAvailableTodayUntil(now);
        expect(until.toISOString()).toBe('2026-12-16T22:59:59.999Z');
        expect(availableTodayLabel(until, now)).toBe('Disponible hoy hasta las 23:59');
    });

    it('caduca sola cuando pasa la hora guardada', () => {
        const until = new Date('2026-12-16T15:00:00Z');
        expect(isAvailableToday(until, new Date('2026-12-16T14:59:59Z'))).toBe(true);
        expect(isAvailableToday(until, until)).toBe(false);
        expect(isAvailableToday(null)).toBe(false);
        expect(availableTodayLabel(until, new Date('2026-12-16T16:00:00Z'))).toBeNull();
    });

    it('escribe la etiqueta en hora de Madrid, con «la» para la una', () => {
        const now = new Date('2026-12-16T10:00:00Z');
        expect(availableTodayLabel('2026-12-16T15:00:00Z', now)).toBe('Disponible hoy hasta las 16:00');
        expect(availableTodayLabel('2026-12-17T00:30:00Z', now)).toBe('Disponible hoy hasta la 01:30');
    });
});
