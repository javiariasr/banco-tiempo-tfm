import { describe, expect, it } from 'vitest';
import {
    PROVIDER_CAP_MULTIPLIER,
    WORKSHOP_LIMITS,
    computeWorkshopDisputeShares,
    computeWorkshopSplit,
    fundThreshold,
    hasStarted,
} from '@/lib/workshop-rules';

describe('Reparto de un taller entre ponente y Fondo Comunitario', () => {
    it('con una o dos reservas el ponente cobra todo y el fondo no recibe nada', () => {
        expect(computeWorkshopSplit(1, 1)).toEqual({
            providerPerBooking: 1,
            fundPerBooking: 0,
            providerTotal: 1,
            fundTotal: 0,
            paidTotal: 1,
        });
        expect(computeWorkshopSplit(1, 2)).toMatchObject({ providerTotal: 2, fundTotal: 0, paidTotal: 2 });
    });

    it('a partir de la tercera reserva una parte va al fondo', () => {
        expect(fundThreshold()).toBe(3);
        expect(computeWorkshopSplit(1, fundThreshold() - 1).fundTotal).toBe(0);
        expect(computeWorkshopSplit(1, fundThreshold()).fundTotal).toBeGreaterThan(0);
    });

    it('redondea hacia abajo lo del ponente y los restos van al fondo', () => {
        // 2,5 × 1 h / 3 = 0,8333… → 0,83 por reserva
        expect(computeWorkshopSplit(1, 3)).toEqual({
            providerPerBooking: 0.83,
            fundPerBooking: 0.17,
            providerTotal: 2.49,
            fundTotal: 0.51,
            paidTotal: 3,
        });
        // 2,5 × 1 h / 4 = 0,625 → 0,62
        expect(computeWorkshopSplit(1, 4)).toMatchObject({ providerPerBooking: 0.62, fundPerBooking: 0.38 });
    });

    it('con el taller lleno el ponente cobra exactamente el tope', () => {
        // 2 h y 10 reservas: tope 5 h, 0,5 h por reserva
        expect(computeWorkshopSplit(2, 10)).toEqual({
            providerPerBooking: 0.5,
            fundPerBooking: 1.5,
            providerTotal: 5,
            fundTotal: 15,
            paidTotal: 20,
        });
    });

    it('sin reservas se calcula como si hubiera una', () => {
        expect(computeWorkshopSplit(1.5, 0)).toEqual(computeWorkshopSplit(1.5, 1));
    });

    it('en todas las combinaciones permitidas el ponente no supera el tope y no se pierden horas', () => {
        for (let d = WORKSHOP_LIMITS.minDuration; d <= WORKSHOP_LIMITS.maxDuration; d += 0.5) {
            for (let n = 1; n <= WORKSHOP_LIMITS.maxParticipants; n++) {
                const s = computeWorkshopSplit(d, n);
                const label = `${d} h, ${n} reservas`;
                expect(s.providerPerBooking, label).toBeLessThanOrEqual(d);
                expect(s.providerTotal, label).toBeLessThanOrEqual(PROVIDER_CAP_MULTIPLIER * d + 1e-9);
                expect(s.fundPerBooking, label).toBeGreaterThanOrEqual(0);
                expect(s.providerPerBooking + s.fundPerBooking, label).toBeCloseTo(d, 9);
                expect(s.providerTotal + s.fundTotal, label).toBeCloseTo(s.paidTotal, 9);
                expect(s.paidTotal, label).toBeCloseTo(d * n, 9);
            }
        }
    });
});

describe('Inicio del taller', () => {
    const at = new Date('2026-12-16T17:00:00Z');

    it('ha empezado justo a la hora y después', () => {
        expect(hasStarted(at, new Date('2026-12-16T16:59:59Z'))).toBe(false);
        expect(hasStarted(at, at)).toBe(true);
        expect(hasStarted(at, new Date('2026-12-16T18:00:00Z'))).toBe(true);
    });
});

describe('computeWorkshopDisputeShares (Hito 11.6)', () => {
    it('en todas las combinaciones: no se pierden centésimas y el ponente nunca cobra más que sin disputa', () => {
        for (let d = 0.5; d <= 4; d += 0.5) {
            for (let n = 1; n <= 30; n++) {
                const { providerPerBooking } = computeWorkshopSplit(d, n);
                for (const charged of [d, Math.round(d * 50) / 100]) {
                    const { provider, fund } = computeWorkshopDisputeShares(d, n, charged);
                    expect(Math.round((provider + fund) * 100)).toBe(Math.round(charged * 100));
                    expect(provider).toBeGreaterThanOrEqual(0);
                    expect(fund).toBeGreaterThanOrEqual(0);
                    expect(provider).toBeLessThanOrEqual(providerPerBooking + 1e-9);
                    // Cobrando la plaza entera, el reparto es el mismo que al confirmar la asistencia
                    if (charged === d) expect(provider).toBe(providerPerBooking);
                }
            }
        }
    });
});
