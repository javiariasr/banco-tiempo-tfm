import { ExchangeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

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
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
    {
        key: 'mentor',
        emoji: '🌟',
        name: 'Mentor Estrella',
        rule: `Completar al menos ${BADGE_THRESHOLDS.mentor.completedAsProvider} intercambios como proveedor y mantener una valoración media de ${BADGE_THRESHOLDS.mentor.minRatingAvg.toFixed(1)} ⭐ o más con al menos ${BADGE_THRESHOLDS.mentor.minRatingCount} reseñas.`,
        rewards: 'La calidad mantenida en el tiempo.',
    },
    {
        key: 'polyvalent',
        emoji: '🧩',
        name: 'Polivalente',
        rule: `Completar intercambios como proveedor en al menos ${BADGE_THRESHOLDS.polyvalent.distinctCategories} categorías distintas (Académico, Idiomas, Tecnología, Hogar u Otros).`,
        rewards: 'La variedad de habilidades que aportas a la comunidad.',
    },
    {
        key: 'ambassador',
        emoji: '🎓',
        name: 'Embajador de Campus',
        rule: `Completar intercambios (dando o recibiendo ayuda) con al menos ${BADGE_THRESHOLDS.ambassador.distinctPeersSameUniversity} personas distintas de tu misma universidad. Requiere tener la universidad indicada en tu perfil.`,
        rewards: 'Tejer comunidad dentro de tu propio campus.',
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

/** Calcula el estado de todas las insignias de un usuario. */
export async function getUserBadges(userId: string): Promise<UserBadge[]> {
    const [user, exchanges] = await Promise.all([
        prisma.user.findUnique({
            where: { id: userId },
            select: { universityId: true, ratingAvg: true, ratingCount: true },
        }),
        prisma.exchange.findMany({
            where: {
                status: ExchangeStatus.COMPLETED,
                OR: [{ requesterId: userId }, { providerId: userId }],
            },
            select: {
                requesterId: true,
                providerId: true,
                requester: { select: { universityId: true } },
                provider: { select: { universityId: true } },
                service: { select: { category: true } },
                helpRequest: { select: { category: true } },
            },
        }),
    ]);

    if (!user) {
        return [];
    }

    const asProvider = exchanges.filter((ex) => ex.providerId === userId);
    const categories = new Set(
        asProvider
            .map((ex) => ex.service?.category ?? ex.helpRequest?.category)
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
