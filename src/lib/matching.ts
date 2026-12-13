import { ExchangeStatus, HelpOfferStatus, HelpRequestStatus, ServiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
    findBestChain,
    recommendForUser,
    type Chain,
    type MatchUser,
    type Recommendation,
} from '@/lib/matching-core';

/** Tope de ofertas y solicitudes que se cargan en memoria */
const MAX_ITEMS = 500;

export type SmartMatches = {
    recommendations: Recommendation[];
    chain: Chain | null;
    /** Nombres de las personas que salen (para mostrarlos sin otra consulta) */
    names: Record<string, string>;
};

/**
 * «Recomendado para ti» y «Cadena de intercambio» de la portada (Hito 7.4).
 * Dos consultas (ofertas activas y solicitudes abiertas de cuentas no
 * borradas) y el cálculo en memoria con matching-core.
 */
export async function getSmartMatches(userId: string): Promise<SmartMatches> {
    const now = new Date();
    const activeUser = { isAnonymized: false };
    const userSelect = {
        id: true,
        name: true,
        universityId: true,
        campusCenterId: true,
        availableTodayUntil: true,
    } as const;

    const [services, requests, myExchanges, myOffers, myRequestCategories, me] = await Promise.all([
        prisma.service.findMany({
            where: { status: ServiceStatus.ACTIVE, provider: activeUser },
            select: {
                id: true,
                title: true,
                description: true,
                category: true,
                modality: true,
                hoursCost: true,
                providerId: true,
                provider: { select: userSelect },
            },
            orderBy: { createdAt: 'desc' },
            take: MAX_ITEMS,
        }),
        prisma.helpRequest.findMany({
            where: { status: HelpRequestStatus.OPEN, requester: activeUser },
            select: {
                id: true,
                title: true,
                description: true,
                category: true,
                modality: true,
                hoursOffered: true,
                requesterId: true,
                requester: { select: userSelect },
            },
            orderBy: { createdAt: 'desc' },
            take: MAX_ITEMS,
        }),
        // Lo que ha pedido (categorías buscadas) y lo que ya tiene en curso
        prisma.exchange.findMany({
            where: { OR: [{ requesterId: userId }, { providerId: userId }] },
            select: {
                status: true,
                requesterId: true,
                serviceId: true,
                helpRequestId: true,
                service: { select: { category: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
        }),
        prisma.helpOffer.findMany({
            where: { helperId: userId, status: { not: HelpOfferStatus.WITHDRAWN } },
            select: { requestId: true },
        }),
        // Sus solicitudes (abiertas o no) también dicen lo que busca
        prisma.helpRequest.findMany({
            where: { requesterId: userId },
            select: { category: true },
            distinct: ['category'],
        }),
        prisma.user.findUnique({ where: { id: userId }, select: userSelect }),
    ]);

    const users = new Map<string, MatchUser>();
    const addUser = (u: (typeof services)[number]['provider']) => {
        if (!users.has(u.id)) {
            users.set(u.id, {
                id: u.id,
                name: u.name,
                universityId: u.universityId,
                campusCenterId: u.campusCenterId,
                availableToday: Boolean(u.availableTodayUntil && u.availableTodayUntil > now),
            });
        }
    };
    services.forEach((s) => addUser(s.provider));
    requests.forEach((r) => addUser(r.requester));
    if (me) addUser(me);

    const plainServices = services.map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        category: s.category,
        modality: s.modality,
        hoursCost: s.hoursCost,
        providerId: s.providerId,
    }));
    const plainRequests = requests.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        category: r.category,
        modality: r.modality,
        hoursOffered: r.hoursOffered,
        requesterId: r.requesterId,
    }));
    const usersList = [...users.values()];

    const active = new Set<ExchangeStatus>([ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED, ExchangeStatus.DISPUTED]);
    const searchedCategories = new Set<string>();
    for (const e of myExchanges) if (e.requesterId === userId && e.service) searchedCategories.add(e.service.category);
    myRequestCategories.forEach((r) => searchedCategories.add(r.category));

    const chain = findBestChain(userId, usersList, plainServices, plainRequests);
    const chainIds = chain ? chain.steps.flatMap((s) => [s.service.id, s.request.id]) : [];

    const excludeIds = [
        ...myExchanges.filter((e) => active.has(e.status)).flatMap((e) => [e.serviceId, e.helpRequestId]),
        ...myOffers.map((o) => o.requestId),
        ...chainIds,
    ].filter((id): id is string => Boolean(id));

    const recommendations = recommendForUser({
        userId,
        users: usersList,
        services: plainServices,
        requests: plainRequests,
        searchedCategories: [...searchedCategories],
        excludeIds,
    });

    const names: Record<string, string> = {};
    for (const u of usersList) names[u.id] = u.name;
    return { recommendations, chain, names };
}
