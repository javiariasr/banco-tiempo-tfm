import { prisma } from '@/lib/prisma';

/**
 * Límites de uso por persona (Hito 11.5). Frenan el abuso, no el uso normal:
 * nadie que use ChronoShare con normalidad debería llegar a verlos.
 * - ai: cada petición a Gemini cuesta dinero (asistente, resumen e ideas).
 * - chatMessage: ráfagas de mensajes en un chat.
 * - report: denuncias, que avisan a toda la moderación.
 * - publish: servicios, peticiones del tablón y talleres, juntos.
 */
export const RATE_LIMITS = {
    ai: { max: 20, windowMs: 60 * 60_000 },
    chatMessage: { max: 20, windowMs: 60_000 },
    report: { max: 10, windowMs: 60 * 60_000 },
    publish: { max: 10, windowMs: 60 * 60_000 },
} as const;

export type RateLimitAction = keyof typeof RATE_LIMITS;

export const RATE_LIMIT_MESSAGES: Record<RateLimitAction, string> = {
    ai: 'Has usado el asistente muchas veces en la última hora. Vuelve a intentarlo más tarde.',
    chatMessage: 'Estás enviando muchos mensajes seguidos. Espera un minuto.',
    report: 'Has enviado muchas denuncias en la última hora. Vuelve a intentarlo más tarde.',
    publish: 'Has publicado mucho en la última hora. Vuelve a intentarlo más tarde.',
};

/**
 * Anota un uso si queda cupo y devuelve si se permite. El bloqueo por persona
 * y acción hace que dos peticiones a la vez no se cuelen las dos con el
 * último hueco libre.
 */
export async function consumeRateLimit(userId: string, action: RateLimitAction): Promise<boolean> {
    const { max, windowMs } = RATE_LIMITS[action];
    const since = new Date(Date.now() - windowMs);

    return prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rate:${userId}:${action}`}))`;
        await tx.rateLimitEvent.deleteMany({ where: { userId, action, createdAt: { lt: since } } });
        const used = await tx.rateLimitEvent.count({ where: { userId, action, createdAt: { gte: since } } });
        if (used >= max) return false;
        await tx.rateLimitEvent.create({ data: { userId, action } });
        return true;
    });
}
