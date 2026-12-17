import { randomInt } from 'node:crypto';
import { ExchangeStatus, Prisma, TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Pasaporte de Competencias (Hito 6.2).
 *
 * El certificado es una **instantánea inmutable**: se calcula en el servidor
 * a partir del libro mayor real (nunca de datos del cliente) y se guarda tal
 * cual se emitió, para que la página pública /verify/[código] muestre siempre
 * lo mismo que el PDF aunque la actividad cambie después.
 *
 * Qué cuenta: las horas **cobradas** (asientos INCOME) por intercambios
 * COMPLETADOS en los que la persona prestó el servicio, ayudó en «Busco
 * ayuda» o impartió un taller. Se usan los asientos y no `hoursAmount`
 * porque en los talleres parte va al Fondo Comunitario y en una disputa
 * resuelta a medias solo se cobra la mitad: el certificado dice lo cobrado.
 */
export const CERTIFICATE_CATEGORIES = ['Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'] as const;

export interface CategoryLine {
    category: string;
    hours: number;
    sessions: number;
}

export interface CertificateSnapshot {
    snapshotName: string;
    snapshotUniversity: string | null;
    snapshotCenter: string | null;
    isVerifiedStudent: boolean;
    totalHoursProvided: number;
    totalExchangesCount: number;
    totalWorkshopsCount: number;
    inPersonVerifiedCount: number;
    ratingAvg: number;
    ratingCount: number;
    categoryBreakdown: CategoryLine[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function computeCertificateSnapshot(userId: string): Promise<CertificateSnapshot | null> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            name: true,
            isAnonymized: true,
            universityOrArea: true,
            ratingAvg: true,
            ratingCount: true,
            university: { select: { name: true, acronym: true } },
            campusCenter: { select: { name: true, municipality: true } },
        },
    });
    if (!user || user.isAnonymized) return null;

    const incomes = await prisma.transaction.findMany({
        where: {
            userId,
            type: TransactionType.INCOME,
            exchange: { status: ExchangeStatus.COMPLETED, providerId: userId },
        },
        select: {
            amount: true,
            exchange: {
                select: {
                    id: true,
                    inPersonVerifiedAt: true,
                    workshopId: true,
                    service: { select: { category: true } },
                    helpRequest: { select: { category: true } },
                    workshop: { select: { category: true } },
                },
            },
        },
    });

    const byCategory = new Map<string, CategoryLine>();
    const exchanges = new Set<string>();
    const workshops = new Set<string>();
    const inPerson = new Set<string>();
    let total = 0;

    for (const t of incomes) {
        const ex = t.exchange!;
        const raw = ex.service?.category ?? ex.helpRequest?.category ?? ex.workshop?.category ?? 'Otros';
        const category = (CERTIFICATE_CATEGORIES as readonly string[]).includes(raw) ? raw : 'Otros';
        const line = byCategory.get(category) ?? { category, hours: 0, sessions: 0 };
        line.hours += t.amount;
        // Un taller con varias reservas es una sola sesión impartida
        const sessionKey = ex.workshopId ? `w:${ex.workshopId}` : `e:${ex.id}`;
        if (!exchanges.has(sessionKey) && !workshops.has(sessionKey)) line.sessions += 1;
        byCategory.set(category, line);

        if (ex.workshopId) workshops.add(sessionKey);
        else exchanges.add(sessionKey);
        if (ex.inPersonVerifiedAt) inPerson.add(ex.id);
        total += t.amount;
    }

    const university = user.university
        ? user.university.acronym
            ? `${user.university.acronym} — ${user.university.name}`
            : user.university.name
        : user.universityOrArea;

    return {
        snapshotName: user.name,
        snapshotUniversity: university ?? null,
        snapshotCenter: user.campusCenter ? `${user.campusCenter.name} (${user.campusCenter.municipality})` : null,
        // Se activará con la verificación por correo institucional (bloque 6.1)
        isVerifiedStudent: false,
        totalHoursProvided: round2(total),
        totalExchangesCount: exchanges.size,
        totalWorkshopsCount: workshops.size,
        inPersonVerifiedCount: inPerson.size,
        ratingAvg: round2(user.ratingAvg),
        ratingCount: user.ratingCount,
        categoryBreakdown: CERTIFICATE_CATEGORIES.map((c) => byCategory.get(c))
            .filter((l): l is CategoryLine => Boolean(l))
            .map((l) => ({ ...l, hours: round2(l.hours) })),
    };
}

// Sin caracteres que se confunden al leerlos o teclearlos (0/O, 1/I/L)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Código legible del tipo CS-2026-7KQ4M9XA (8 caracteres aleatorios: ~8·10¹¹ combinaciones). */
export function generateVerificationCode(date = new Date()): string {
    let random = '';
    for (let i = 0; i < 8; i++) random += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return `CS-${date.getFullYear()}-${random}`;
}

/** Normaliza lo que se teclea en /verify: mayúsculas y sin espacios. */
export function normalizeVerificationCode(input: string): string {
    return input.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * ¿Son iguales dos instantáneas? (para no emitir duplicados sin cambios)
 * Se comparan campo a campo: PostgreSQL (JSONB) reordena las claves del
 * desglose, así que comparar el JSON como texto daría falsos «cambios».
 */
type StoredSnapshot = Omit<CertificateSnapshot, 'categoryBreakdown'> & { categoryBreakdown: Prisma.JsonValue };

export function sameSnapshot(a: CertificateSnapshot, b: StoredSnapshot): boolean {
    const scalars: (keyof Omit<CertificateSnapshot, 'categoryBreakdown'>)[] = [
        'snapshotName',
        'snapshotUniversity',
        'snapshotCenter',
        'isVerifiedStudent',
        'totalHoursProvided',
        'totalExchangesCount',
        'totalWorkshopsCount',
        'inPersonVerifiedCount',
        'ratingAvg',
        'ratingCount',
    ];
    if (scalars.some((k) => a[k] !== b[k])) return false;
    const lines = (l: CategoryLine[]) => l.map((x) => `${x.category}|${x.hours}|${x.sessions}`).join(';');
    return lines(a.categoryBreakdown) === lines((b.categoryBreakdown ?? []) as unknown as CategoryLine[]);
}
