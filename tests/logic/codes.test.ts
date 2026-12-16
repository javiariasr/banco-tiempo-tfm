import { describe, expect, it } from 'vitest';
import { ExchangeStatus, Prisma, ServiceModality } from '@prisma/client';
import {
    CHECKIN_CODE_LENGTH,
    generateCheckinCode,
    generateCheckinToken,
    hashSecret,
    isCheckinActive,
    isCheckinEligible,
    matchesHash,
    normalizeCheckinCode,
} from '@/lib/checkin';
import {
    type CertificateSnapshot,
    generateVerificationCode,
    normalizeVerificationCode,
    sameSnapshot,
} from '@/lib/certificates';

// Sin caracteres que se confunden (0/O, 1/I/L)
const SAFE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/;

describe('Cierre presencial con QR', () => {
    it('el código corto tiene 6 caracteres sin letras ni cifras confusas', () => {
        for (let i = 0; i < 300; i++) {
            const code = generateCheckinCode();
            expect(code).toHaveLength(CHECKIN_CODE_LENGTH);
            expect(code).toMatch(SAFE);
        }
    });

    it('el token del QR es largo y no se repite', () => {
        const tokens = new Set(Array.from({ length: 100 }, () => generateCheckinToken()));
        expect(tokens.size).toBe(100);
        for (const t of tokens) expect(t).toMatch(/^[0-9a-f]{40}$/);
    });

    it('normaliza lo que se teclea: mayúsculas, sin espacios ni guiones', () => {
        expect(normalizeCheckinCode('ab-c d2')).toBe('ABCD2');
        expect(normalizeCheckinCode(' k7m-q9p ')).toBe('K7MQ9P');
    });

    it('solo guarda el hash y lo compara correctamente', () => {
        const code = 'K7MQ9P';
        const stored = hashSecret(code);
        expect(stored).toMatch(/^[0-9a-f]{64}$/);
        expect(stored).not.toContain(code);
        expect(matchesHash(code, stored)).toBe(true);
        expect(matchesHash('K7MQ9R', stored)).toBe(false);
        expect(matchesHash(code, null)).toBe(false);
        // Un hash guardado mal formado no hace fallar la comparación
        expect(matchesHash(code, 'abc')).toBe(false);
    });

    it('solo vale para sesiones presenciales aceptadas que no son talleres', () => {
        const base = {
            status: ExchangeStatus.ACCEPTED,
            workshopId: null,
            service: { modality: ServiceModality.IN_PERSON },
        };
        expect(isCheckinEligible(base)).toBe(true);
        expect(
            isCheckinEligible({
                status: ExchangeStatus.ACCEPTED,
                workshopId: null,
                service: null,
                helpRequest: { modality: ServiceModality.IN_PERSON },
            })
        ).toBe(true);
        expect(isCheckinEligible({ ...base, service: { modality: ServiceModality.ONLINE } })).toBe(false);
        expect(isCheckinEligible({ ...base, status: ExchangeStatus.PENDING })).toBe(false);
        expect(isCheckinEligible({ ...base, status: ExchangeStatus.COMPLETED })).toBe(false);
        expect(isCheckinEligible({ ...base, workshopId: 'taller-1' })).toBe(false);
    });

    it('el código está activo hasta que caduca', () => {
        const future = new Date(Date.now() + 60_000);
        const past = new Date(Date.now() - 1_000);
        expect(isCheckinActive({ checkinTokenHash: 'h', checkinExpiresAt: future })).toBe(true);
        expect(isCheckinActive({ checkinTokenHash: 'h', checkinExpiresAt: past })).toBe(false);
        expect(isCheckinActive({ checkinTokenHash: null, checkinExpiresAt: future })).toBe(false);
        expect(isCheckinActive({ checkinTokenHash: 'h', checkinExpiresAt: null })).toBe(false);
    });
});

describe('Código de verificación del Pasaporte de Competencias', () => {
    it('sigue el formato CS-año-8 caracteres', () => {
        for (let i = 0; i < 200; i++) {
            const code = generateVerificationCode(new Date('2026-06-15T12:00:00Z'));
            expect(code).toMatch(/^CS-2026-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
        }
    });

    it('normaliza lo que se teclea en /verify', () => {
        expect(normalizeVerificationCode('  cs-2026-7kq4 m9xa ')).toBe('CS-2026-7KQ4M9XA');
    });

    const snapshot: CertificateSnapshot = {
        snapshotName: 'Persona de prueba',
        snapshotUniversity: 'Universidad de pruebas',
        snapshotCenter: null,
        isVerifiedStudent: true,
        totalHoursProvided: 6.5,
        totalExchangesCount: 5,
        totalWorkshopsCount: 1,
        inPersonVerifiedCount: 2,
        ratingAvg: 4.8,
        ratingCount: 4,
        categoryBreakdown: [
            { category: 'Académico', hours: 4, sessions: 3 },
            { category: 'Idiomas', hours: 2.5, sessions: 2 },
        ],
    };

    it('considera iguales dos instantáneas aunque la base de datos reordene las claves del desglose', () => {
        // Así devuelve PostgreSQL (JSONB) el desglose: las claves en otro orden
        const stored = {
            ...snapshot,
            categoryBreakdown: [
                { hours: 4, sessions: 3, category: 'Académico' },
                { hours: 2.5, sessions: 2, category: 'Idiomas' },
            ],
        };
        expect(sameSnapshot(snapshot, stored)).toBe(true);
    });

    it('detecta cualquier cambio en los datos o en el desglose', () => {
        // Lo guardado llega de la base de datos con el desglose como JSON
        const stored = (s: CertificateSnapshot) => ({ ...s, categoryBreakdown: s.categoryBreakdown as unknown as Prisma.JsonValue });
        expect(sameSnapshot(snapshot, stored(snapshot))).toBe(true);
        expect(sameSnapshot(snapshot, stored({ ...snapshot, totalHoursProvided: 7 }))).toBe(false);
        expect(sameSnapshot(snapshot, stored({ ...snapshot, snapshotCenter: 'Campus Sur' }))).toBe(false);
        expect(
            sameSnapshot(
                snapshot,
                stored({ ...snapshot, categoryBreakdown: [{ category: 'Académico', hours: 4, sessions: 3 }] })
            )
        ).toBe(false);
        expect(sameSnapshot({ ...snapshot, categoryBreakdown: [] }, { ...snapshot, categoryBreakdown: null })).toBe(true);
    });
});
