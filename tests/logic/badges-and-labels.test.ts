import { describe, expect, it } from 'vitest';
import { BADGE_THRESHOLDS, computeBadges } from '@/lib/badges';
import { anonymizedEmail, canDelete } from '@/lib/account-deletion';
import {
    displayTransactionDescription,
    exchangeHoursLabel,
    transferCounterpartPrefix,
} from '@/lib/hours-vocabulary';
import { buildExchangeIcs, buildGoogleCalendarUrl, formatCalendarUtc } from '@/lib/calendar';
import { getExchangeTimeline, getNextStep } from '@/lib/exchange-steps';

type BadgeUser = Parameters<typeof computeBadges>[0];
type BadgeExchange = Parameters<typeof computeBadges>[1][number];

const me: BadgeUser = { id: 'yo', universityId: 'uni-1', ratingAvg: 4.5, ratingCount: 5 };

function asProvider(category: string, peer = 'otra', peerUniversity: string | null = null): BadgeExchange {
    return {
        providerId: me.id,
        requesterId: peer,
        provider: { universityId: me.universityId },
        requester: { universityId: peerUniversity },
        service: { category },
        helpRequest: null,
        workshop: null,
    };
}

function asRequester(peer: string, peerUniversity: string | null): BadgeExchange {
    return {
        providerId: peer,
        requesterId: me.id,
        provider: { universityId: peerUniversity },
        requester: { universityId: me.universityId },
        service: { category: 'Idiomas' },
        helpRequest: null,
        workshop: null,
    };
}

const earned = (user: BadgeUser, exchanges: BadgeExchange[]) =>
    Object.fromEntries(computeBadges(user, exchanges).map((b) => [b.key, b.earned]));

describe('Insignias', () => {
    it('Mentor Estrella: 5 intercambios como proveedor, media de 4,5 y 5 reseñas', () => {
        const five = Array.from({ length: BADGE_THRESHOLDS.mentor.completedAsProvider }, () => asProvider('Académico'));
        expect(earned(me, five).mentor).toBe(true);
        expect(earned(me, five.slice(1)).mentor).toBe(false);
        expect(earned({ ...me, ratingAvg: 4.4 }, five).mentor).toBe(false);
        expect(earned({ ...me, ratingCount: 4 }, five).mentor).toBe(false);
        // Lo recibido no cuenta para esta insignia
        expect(earned(me, [...five.slice(1), asRequester('otra', null)]).mentor).toBe(false);
    });

    it('Polivalente: tres categorías distintas como proveedor, de servicios, peticiones o talleres', () => {
        const fromRequest = { ...asProvider('x'), service: null, helpRequest: { category: 'Idiomas' } };
        const fromWorkshop = { ...asProvider('x'), service: null, workshop: { category: 'Hogar' } };
        expect(earned(me, [asProvider('Académico'), fromRequest, fromWorkshop]).polyvalent).toBe(true);
        expect(earned(me, [asProvider('Académico'), asProvider('Académico'), fromRequest]).polyvalent).toBe(false);
    });

    it('Embajador de Campus: tres personas distintas de la misma universidad, dando o recibiendo', () => {
        const three = [asProvider('Académico', 'p1', 'uni-1'), asRequester('p2', 'uni-1'), asRequester('p3', 'uni-1')];
        expect(earned(me, three).ambassador).toBe(true);
        // Repetir con la misma persona no suma
        expect(earned(me, [...three.slice(0, 2), asRequester('p2', 'uni-1')]).ambassador).toBe(false);
        // Otra universidad no cuenta
        expect(earned(me, [...three.slice(0, 2), asRequester('p3', 'uni-2')]).ambassador).toBe(false);
    });

    it('sin universidad en el perfil no se puede conseguir y la barra lo explica', () => {
        const noUniversity = { ...me, universityId: null };
        const badges = computeBadges(noUniversity, [asRequester('p1', null), asRequester('p2', null), asRequester('p3', null)]);
        const ambassador = badges.find((b) => b.key === 'ambassador')!;
        expect(ambassador.earned).toBe(false);
        expect(ambassador.progress[0]).toMatchObject({ current: 0, target: 3 });
        expect(ambassador.progress[0].label).toContain('indica tu universidad en el perfil');
    });

    it('muestra el progreso de cada requisito', () => {
        const mentor = computeBadges(me, [asProvider('Académico')]).find((b) => b.key === 'mentor')!;
        expect(mentor.progress.map((p) => [p.current, p.target])).toEqual([
            [1, 5],
            [5, 5],
            [4.5, 4.5],
        ]);
    });
});

describe('Borrado de cuenta', () => {
    it('solo se puede borrar sin intercambios ni talleres en curso y sin ser administrador', () => {
        expect(canDelete({ isAdmin: false, activeExchanges: 0, upcomingWorkshops: 0 })).toBe(true);
        expect(canDelete({ isAdmin: true, activeExchanges: 0, upcomingWorkshops: 0 })).toBe(false);
        expect(canDelete({ isAdmin: false, activeExchanges: 1, upcomingWorkshops: 0 })).toBe(false);
        expect(canDelete({ isAdmin: false, activeExchanges: 0, upcomingWorkshops: 1 })).toBe(false);
    });

    it('el correo anónimo usa un dominio reservado que no recibe correo', () => {
        expect(anonymizedEmail('abc123')).toBe('eliminado-abc123@anon.invalid');
    });
});

describe('Vocabulario de las horas', () => {
    it('traduce los textos antiguos con «Escrow» al mostrarlos', () => {
        expect(displayTransactionDescription('Retención Escrow por reserva en el taller: Excel', 'ESCROW_HOLD')).toBe(
            'Reserva de plaza en el taller: Excel'
        );
        expect(displayTransactionDescription('Retención Escrow por servicio: Inglés', 'ESCROW_HOLD')).toBe(
            'Reserva por servicio: Inglés'
        );
        expect(displayTransactionDescription('Devolución Escrow por cancelación', 'ESCROW_RELEASE')).toBe(
            'Devolución por cancelación'
        );
        expect(displayTransactionDescription('Pago por clases', 'EXPENSE')).toBe('Pago por clases');
    });

    it('usa un texto por defecto si el movimiento no tiene descripción', () => {
        expect(displayTransactionDescription(null, 'WELCOME_BONUS')).toBe('Horas de regalo al crear la cuenta');
    });

    it('explica qué ha pasado con las horas según el estado', () => {
        expect(exchangeHoursLabel('PENDING', 1.5)).toBe('1,5 h reservadas');
        expect(exchangeHoursLabel('ACCEPTED', 1)).toBe('1 h reservadas');
        expect(exchangeHoursLabel('COMPLETED', 2)).toBe('2 h pagadas');
        expect(exchangeHoursLabel('CANCELLED', 2)).toBe('2 h devueltas');
        expect(exchangeHoursLabel('DISPUTED', 2)).toBe('2 h congeladas en revisión');
    });

    it('rotula las transferencias según el sentido', () => {
        expect(transferCounterpartPrefix('PEER_TRANSFER_OUT')).toBe('Enviadas a');
        expect(transferCounterpartPrefix('PEER_TRANSFER_IN')).toBe('Recibidas de');
        expect(transferCounterpartPrefix('INCOME')).toBeNull();
    });
});

describe('Calendario', () => {
    const details = {
        exchangeId: 'ex1',
        serviceTitle: 'Repaso de cálculo; derivadas, integrales',
        modality: 'IN_PERSON' as const,
        hoursAmount: 1.5,
        scheduledAt: new Date('2026-12-17T16:00:00.000Z'),
        otherUserName: 'Persona de prueba',
    };

    it('escribe las fechas en el formato básico UTC', () => {
        expect(formatCalendarUtc(new Date('2026-12-16T10:30:05.123Z'))).toBe('20261216T103005Z');
    });

    it('el evento dura las horas del intercambio', () => {
        const url = new URL(buildGoogleCalendarUrl(details));
        expect(url.searchParams.get('dates')).toBe('20261217T160000Z/20261217T173000Z');
        expect(url.searchParams.get('text')).toBe('[ChronoShare] Repaso de cálculo; derivadas, integrales');
        expect(url.searchParams.get('location')).toBe('Presencial (acordado en ChronoShare)');
    });

    it('genera un .ics válido con saltos CRLF y el texto escapado', () => {
        const ics = buildExchangeIcs({ ...details, roomUrl: 'http://localhost:3000/exchanges/ex1' });
        const lines = ics.split('\r\n');
        expect(lines[0]).toBe('BEGIN:VCALENDAR');
        expect(lines).toContain('UID:exchange-ex1@chronoshare.local');
        expect(lines).toContain('DTSTART:20261217T160000Z');
        expect(lines).toContain('DTEND:20261217T173000Z');
        expect(lines).toContain('SUMMARY:[ChronoShare] Repaso de cálculo\\; derivadas\\, integrales');
        const description = lines.find((l) => l.startsWith('DESCRIPTION:'))!;
        expect(description).toContain('(1\\,5 h).\\nCon: Persona de prueba\\nModalidad: Presencial');
        expect(description).toContain('Sala del intercambio: http://localhost:3000/exchanges/ex1');
        expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
        expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    });
});

describe('Pasos del intercambio', () => {
    const ctx = {
        status: 'ACCEPTED' as const,
        hoursAmount: 1,
        scheduledAt: null,
        isRequester: true,
        otherName: 'Ana',
        isWorkshop: false,
        workshopStarted: false,
    };

    it('marca el primer paso pendiente como el actual', () => {
        expect(getExchangeTimeline(ctx).map((s) => s.state)).toEqual(['done', 'done', 'current', 'upcoming']);
        expect(getExchangeTimeline({ ...ctx, status: 'COMPLETED' }).every((s) => s.state === 'done')).toBe(true);
    });

    it('un intercambio cancelado o en disputa muestra dónde se ha parado', () => {
        expect(getExchangeTimeline({ ...ctx, status: 'CANCELLED' }).map((s) => [s.key, s.state])).toEqual([
            ['requested', 'done'],
            ['cancelled', 'stopped'],
        ]);
        expect(getExchangeTimeline({ ...ctx, status: 'DISPUTED' })[1].label).toBe('Incidencia en revisión');
    });

    it('dice a quién le toca', () => {
        expect(getNextStep({ ...ctx, status: 'PENDING' }).tone).toBe('wait');
        expect(getNextStep({ ...ctx, status: 'PENDING', isRequester: false }).tone).toBe('action');
        expect(getNextStep(ctx).title).toBe('Te toca: acordar fecha y hora');
        expect(getNextStep({ ...ctx, isWorkshop: true, workshopStarted: true }).title).toBe(
            'Te toca: confirma tu asistencia'
        );
    });
});
