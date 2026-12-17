import {
    ExchangeStatus,
    HelpRequestStatus,
    ServiceStatus,
    TransactionType,
    WorkshopStatus,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCommunityFundBalance } from '@/lib/workshops';

/**
 * Métricas agregadas y anónimas para el dashboard público de impacto (/impact).
 *
 * Ninguna cifra identifica a una persona: el ranking solo incluye universidades
 * y centros con al menos MIN_ACTIVE_USERS_FOR_RANKING usuarios con actividad,
 * para que no se pueda deducir la actividad de alguien concreto.
 *
 * Los intercambios completados se cargan y agregan en memoria: a la escala del
 * piloto es lo más simple y legible. Con miles de intercambios convendría pasar
 * estas agregaciones a SQL (`groupBy` / vistas materializadas).
 */
export const MIN_ACTIVE_USERS_FOR_RANKING = 3;
const MONTHS_IN_TREND = 6;

export interface RankingEntry {
    id: string;
    name: string;
    hours: number;
    exchanges: number;
    activeUsers: number;
}

export interface ImpactStats {
    totals: {
        hoursExchanged: number;
        completedExchanges: number;
        activeUsers: number;
        registeredUsers: number;
        activeServices: number;
        openHelpRequests: number;
        resolvedHelpRequests: number;
        /** Talleres con fecha pasada y al menos una asistencia confirmada. */
        workshopsHeld: number;
        upcomingWorkshops: number;
    };
    money: {
        emitted: number;
        circulating: number;
        held: number;
        fund: number;
        balanced: boolean;
    };
    byCategory: { category: string; hours: number; exchanges: number }[];
    byMonth: { label: string; hours: number }[];
    universities: RankingEntry[];
    centers: RankingEntry[];
}

interface Bucket {
    hours: number;
    exchanges: number;
    users: Set<string>;
}

function addToBucket(map: Map<string, Bucket>, key: string, hours: number, userIds: string[]) {
    const bucket = map.get(key) ?? { hours: 0, exchanges: 0, users: new Set<string>() };
    bucket.hours += hours;
    bucket.exchanges += 1;
    userIds.forEach((id) => bucket.users.add(id));
    map.set(key, bucket);
}

function toRanking(map: Map<string, Bucket>, names: Map<string, string>): RankingEntry[] {
    return [...map.entries()]
        .filter(([, b]) => b.users.size >= MIN_ACTIVE_USERS_FOR_RANKING)
        .map(([id, b]) => ({
            id,
            name: names.get(id) ?? 'Desconocido',
            hours: b.hours,
            exchanges: b.exchanges,
            activeUsers: b.users.size,
        }))
        .sort((a, b) => b.hours - a.hours)
        .slice(0, 10);
}

export async function getImpactStats(): Promise<ImpactStats> {
    const [completed, registeredUsers, activeServices, openHelpRequests, balances, emitted] =
        await Promise.all([
            prisma.exchange.findMany({
                where: { status: ExchangeStatus.COMPLETED },
                select: {
                    hoursAmount: true,
                    updatedAt: true,
                    helpRequestId: true,
                    requesterId: true,
                    providerId: true,
                    service: { select: { category: true } },
                    helpRequest: { select: { category: true } },
                    workshop: { select: { category: true } },
                    requester: { select: { universityId: true, campusCenterId: true } },
                    provider: { select: { universityId: true, campusCenterId: true } },
                },
            }),
            prisma.user.count({ where: { isAnonymized: false } }), // miembros: sin cuentas borradas
            prisma.service.count({ where: { status: ServiceStatus.ACTIVE } }),
            prisma.helpRequest.count({ where: { status: HelpRequestStatus.OPEN } }),
            prisma.user.aggregate({ _sum: { availableHours: true, heldHours: true } }),
            prisma.transaction.aggregate({
                where: { type: TransactionType.WELCOME_BONUS },
                _sum: { amount: true },
            }),
        ]);
    const [fund, workshopsHeld, upcomingWorkshops] = await Promise.all([
        getCommunityFundBalance(),
        prisma.workshop.count({
            where: {
                scheduledAt: { lte: new Date() },
                exchanges: { some: { status: ExchangeStatus.COMPLETED } },
            },
        }),
        prisma.workshop.count({
            where: { status: WorkshopStatus.OPEN, scheduledAt: { gt: new Date() } },
        }),
    ]);

    const activeUsers = new Set<string>();
    const resolvedHelpRequests = new Set<string>();
    const categories = new Map<string, { hours: number; exchanges: number }>();
    const universities = new Map<string, Bucket>();
    const centers = new Map<string, Bucket>();

    // Tendencia: últimos N meses naturales, incluido el actual
    const now = new Date();
    const months = Array.from({ length: MONTHS_IN_TREND }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS_IN_TREND - 1 - i), 1);
        return {
            key: `${d.getFullYear()}-${d.getMonth()}`,
            label: d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }),
            hours: 0,
        };
    });
    const monthIndex = new Map(months.map((m, i) => [m.key, i]));

    let hoursExchanged = 0;

    for (const ex of completed) {
        hoursExchanged += ex.hoursAmount;
        activeUsers.add(ex.requesterId);
        activeUsers.add(ex.providerId);
        if (ex.helpRequestId) resolvedHelpRequests.add(ex.helpRequestId);

        const category = ex.service?.category ?? ex.helpRequest?.category ?? ex.workshop?.category ?? 'Otros';
        const cat = categories.get(category) ?? { hours: 0, exchanges: 0 };
        cat.hours += ex.hoursAmount;
        cat.exchanges += 1;
        categories.set(category, cat);

        // `updatedAt` de un intercambio COMPLETED es el momento en que se completó
        const idx = monthIndex.get(`${ex.updatedAt.getFullYear()}-${ex.updatedAt.getMonth()}`);
        if (idx !== undefined) months[idx].hours += ex.hoursAmount;

        // Cada universidad/centro implicado suma el intercambio una sola vez,
        // aunque ambas partes pertenezcan a él.
        const participants = [
            { id: ex.requesterId, ...ex.requester },
            { id: ex.providerId, ...ex.provider },
        ];
        const uniIds = new Set(participants.map((p) => p.universityId).filter((v): v is string => Boolean(v)));
        for (const uniId of uniIds) {
            addToBucket(universities, uniId, ex.hoursAmount, participants.filter((p) => p.universityId === uniId).map((p) => p.id));
        }
        const centerIds = new Set(participants.map((p) => p.campusCenterId).filter((v): v is string => Boolean(v)));
        for (const centerId of centerIds) {
            addToBucket(centers, centerId, ex.hoursAmount, participants.filter((p) => p.campusCenterId === centerId).map((p) => p.id));
        }
    }

    const [universityNames, centerNames] = await Promise.all([
        prisma.university.findMany({
            where: { id: { in: [...universities.keys()] } },
            select: { id: true, name: true, acronym: true },
        }),
        prisma.campusCenter.findMany({
            where: { id: { in: [...centers.keys()] } },
            select: { id: true, name: true },
        }),
    ]);

    const circulating = balances._sum.availableHours ?? 0;
    const held = balances._sum.heldHours ?? 0;
    const emittedHours = emitted._sum.amount ?? 0;

    return {
        totals: {
            hoursExchanged,
            completedExchanges: completed.length,
            activeUsers: activeUsers.size,
            registeredUsers,
            activeServices,
            openHelpRequests,
            resolvedHelpRequests: resolvedHelpRequests.size,
            workshopsHeld,
            upcomingWorkshops,
        },
        money: {
            emitted: emittedHours,
            circulating,
            held,
            fund,
            // Tolerancia por la aritmética en coma flotante de los saldos
            balanced: Math.abs(emittedHours - (circulating + held + fund)) < 0.001,
        },
        byCategory: [...categories.entries()]
            .map(([category, v]) => ({ category, ...v }))
            .sort((a, b) => b.hours - a.hours),
        byMonth: months.map(({ label, hours }) => ({ label, hours })),
        universities: toRanking(
            universities,
            new Map(universityNames.map((u) => [u.id, u.acronym ? `${u.name} (${u.acronym})` : u.name]))
        ),
        centers: toRanking(centers, new Map(centerNames.map((c) => [c.id, c.name]))),
    };
}

export interface LandingStats {
    hoursExchanged: number;
    completedExchanges: number;
    registeredUsers: number;
    universities: number;
    activeServices: number;
}

/**
 * Cifras en vivo para la portada de visitantes (Hito 5, M-01). Solo agregados,
 * para que la portada cargue rápido; las mismas definiciones que /impact.
 */
export async function getLandingStats(): Promise<LandingStats> {
    const [completed, registeredUsers, universities, activeServices] = await Promise.all([
        prisma.exchange.aggregate({
            where: { status: ExchangeStatus.COMPLETED },
            _sum: { hoursAmount: true },
            _count: true,
        }),
        prisma.user.count({ where: { isAnonymized: false } }),
        prisma.university.count({ where: { users: { some: {} } } }),
        prisma.service.count({ where: { status: ServiceStatus.ACTIVE } }),
    ]);
    return {
        hoursExchanged: completed._sum.hoursAmount ?? 0,
        completedExchanges: completed._count,
        registeredUsers,
        universities,
        activeServices,
    };
}
