import { ExchangeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { formatRating } from '@/lib/format';

/**
 * Insignias verificables.
 *
 * No se guardan en base de datos: se recalculan en cada consulta a partir de
 * intercambios completados y reseñas, así que no pueden falsificarse ni quedar
 * desactualizadas. Cada insignia expone su regla y las pruebas que la sustentan,
 * para que cualquiera pueda comprobarla.
 *
 * Los umbrales se ajustan aquí.
 */
export const BADGE_THRESHOLDS = {
    mentor: { completedAsProvider: 5, minRatingAvg: 4.5, minRatingCount: 5 },
    polyvalent: { distinctCategories: 3 },
    ambassador: { distinctPeersSameUniversity: 3 },
} as const;

export type BadgeKey = 'mentor' | 'polyvalent' | 'ambassador';

export interface BadgeDefinition {
    key: BadgeKey;
    emoji: string;
    name: string;
    /** Regla en lenguaje natural, tal como se muestra a los usuarios. */
    rule: string;
    /** Qué valora la insignia. */
    rewards: string;
    /** Frase corta en tercera persona para el tooltip de las tarjetas. */
    summary: string;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
    {
        key: 'mentor',
        emoji: '🌟',
        name: 'Mentor Estrella',
        rule: `Completar al menos ${BADGE_THRESHOLDS.mentor.completedAsProvider} intercambios como proveedor y mantener una valoración media de ${formatRating(BADGE_THRESHOLDS.mentor.minRatingAvg)} ⭐ o más con al menos ${BADGE_THRESHOLDS.mentor.minRatingCount} reseñas.`,
        rewards: 'La calidad mantenida en el tiempo.',
        summary: `Ha completado ${BADGE_THRESHOLDS.mentor.completedAsProvider} o más intercambios ayudando a otros, con una valoración media de ${formatRating(BADGE_THRESHOLDS.mentor.minRatingAvg)} ⭐ o superior.`,
    },
    {
        key: 'polyvalent',
        emoji: '🧩',
        name: 'Polivalente',
        rule: `Completar intercambios como proveedor en al menos ${BADGE_THRESHOLDS.polyvalent.distinctCategories} categorías distintas (Académico, Idiomas, Tecnología, Hogar u Otros).`,
        rewards: 'La variedad de habilidades que aportas a la comunidad.',
        summary: `Ha ayudado a otros en ${BADGE_THRESHOLDS.polyvalent.distinctCategories} o más categorías distintas.`,
    },
    {
        key: 'ambassador',
        emoji: '📣',
        name: 'Embajador de Campus',
        rule: `Completar intercambios (dando o recibiendo ayuda) con al menos ${BADGE_THRESHOLDS.ambassador.distinctPeersSameUniversity} personas distintas de tu misma universidad. Requiere tener la universidad indicada en tu perfil.`,
        rewards: 'Tejer comunidad dentro de tu propio campus.',
        summary: `Ha hecho intercambios con ${BADGE_THRESHOLDS.ambassador.distinctPeersSameUniversity} o más personas distintas de su universidad.`,
    },
];

export interface BadgeProgressItem {
    label: string;
    current: number;
    target: number;
    /** Formato del valor: entero o decimal con una cifra (medias). */
    decimals?: number;
}

export interface UserBadge extends BadgeDefinition {
    earned: boolean;
    progress: BadgeProgressItem[];
}

const completedExchangeSelect = {
    requesterId: true,
    providerId: true,
    requester: { select: { universityId: true } },
    provider: { select: { universityId: true } },
    service: { select: { category: true } },
    helpRequest: { select: { category: true } },
    workshop: { select: { category: true } },
} as const;

interface BadgeUserData {
    id: string;
    universityId: string | null;
    ratingAvg: number;
    ratingCount: number;
}

interface BadgeExchangeData {
    requesterId: string;
    providerId: string;
    requester: { universityId: string | null };
    provider: { universityId: string | null };
    service: { category: string } | null;
    helpRequest: { category: string } | null;
    workshop: { category: string } | null;
}

/** Aplica las reglas de las insignias a los datos ya cargados de un usuario (función pura). */
function computeBadges(user: BadgeUserData, exchanges: BadgeExchangeData[]): UserBadge[] {
    const userId = user.id;
    const asProvider = exchanges.filter((ex) => ex.providerId === userId);
    const categories = new Set(
        asProvider
            .map((ex) => ex.service?.category ?? ex.helpRequest?.category ?? ex.workshop?.category)
            .filter((c): c is string => Boolean(c))
    );

    const peersSameUniversity = new Set<string>();
    if (user.universityId) {
        for (const ex of exchanges) {
            const isProvider = ex.providerId === userId;
            const peerId = isProvider ? ex.requesterId : ex.providerId;
            const peerUniversity = isProvider ? ex.requester.universityId : ex.provider.universityId;
            if (peerUniversity === user.universityId) {
                peersSameUniversity.add(peerId);
            }
        }
    }

    const t = BADGE_THRESHOLDS;
    const progressByKey: Record<BadgeKey, BadgeProgressItem[]> = {
        mentor: [
            { label: 'Intercambios completados como proveedor', current: asProvider.length, target: t.mentor.completedAsProvider },
            { label: 'Reseñas recibidas', current: user.ratingCount, target: t.mentor.minRatingCount },
            { label: 'Valoración media', current: user.ratingAvg, target: t.mentor.minRatingAvg, decimals: 1 },
        ],
        polyvalent: [
            { label: 'Categorías distintas como proveedor', current: categories.size, target: t.polyvalent.distinctCategories },
        ],
        ambassador: [
            {
                label: user.universityId
                    ? 'Personas distintas de tu universidad'
                    : 'Personas distintas de tu universidad (indica tu universidad en el perfil)',
                current: peersSameUniversity.size,
                target: t.ambassador.distinctPeersSameUniversity,
            },
        ],
    };

    return BADGE_DEFINITIONS.map((definition) => {
        const progress = progressByKey[definition.key];
        return {
            ...definition,
            progress,
            earned: progress.every((item) => item.current >= item.target),
        };
    });
}

/**
 * Calcula las insignias de varios usuarios con solo dos consultas, sea cual sea
 * su número (para listados como el marketplace, sin consultas N+1).
 */
export async function getBadgesForUsers(userIds: string[]): Promise<Map<string, UserBadge[]>> {
    const ids = [...new Set(userIds)];
    const result = new Map<string, UserBadge[]>();
    if (ids.length === 0) {
        return result;
    }

    const [users, exchanges] = await Promise.all([
        prisma.user.findMany({
            where: { id: { in: ids } },
            select: { id: true, universityId: true, ratingAvg: true, ratingCount: true },
        }),
        prisma.exchange.findMany({
            where: {
                status: ExchangeStatus.COMPLETED,
                OR: [{ requesterId: { in: ids } }, { providerId: { in: ids } }],
            },
            select: completedExchangeSelect,
        }),
    ]);

    const byUser = new Map<string, BadgeExchangeData[]>(ids.map((id) => [id, []]));
    for (const ex of exchanges) {
        byUser.get(ex.requesterId)?.push(ex);
        if (ex.providerId !== ex.requesterId) byUser.get(ex.providerId)?.push(ex);
    }

    for (const user of users) {
        result.set(user.id, computeBadges(user, byUser.get(user.id) ?? []));
    }
    return result;
}

/** Calcula el estado de todas las insignias de un usuario. */
export async function getUserBadges(userId: string): Promise<UserBadge[]> {
    return (await getBadgesForUsers([userId])).get(userId) ?? [];
}

/** Solo las insignias conseguidas, a partir del resultado de getBadgesForUsers. */
export function earnedBadges(badgesByUser: Map<string, UserBadge[]>, userId: string): UserBadge[] {
    return (badgesByUser.get(userId) ?? []).filter((b) => b.earned);
}
