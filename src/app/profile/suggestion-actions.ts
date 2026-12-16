'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { RATE_LIMIT_MESSAGES, consumeRateLimit } from '@/lib/rate-limit';
import { getSuggestedServicesForUser, type SuggestionsResult } from '@/lib/service-suggestions';
import {
    SUGGESTION_HOURS,
    isValidSuggestion,
    normalizeText,
    type ServiceSuggestion,
} from '@/lib/service-suggestions-shared';

async function currentUserId(): Promise<string | null> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { isAnonymized: true } });
    return dbUser && !dbUser.isAnonymized ? user.id : null;
}

/** Ideas de servicio para quien ha iniciado sesión (Hito 7.1) */
export async function loadServiceSuggestions(seen: string[] = []): Promise<SuggestionsResult | { error: string }> {
    const userId = await currentUserId();
    if (!userId) return { error: 'Inicia sesión para ver ideas de servicio.' };
    const cleanSeen = (Array.isArray(seen) ? seen : []).filter((t) => typeof t === 'string').slice(0, 30);
    return getSuggestedServicesForUser(userId, cleanSeen);
}

export type PublishSuggestionResult = { ok: true; serviceId: string } | { ok: false; error: string; serviceId?: string };

/**
 * «Publicar en 1 clic» (Hito 7.1): crea el servicio activo, de 1 hora y en
 * línea. Se valida otra vez en el servidor (la idea llega del cliente) y no se
 * deja publicar dos veces el mismo título.
 */
export async function publishSuggestedService(suggestion: ServiceSuggestion): Promise<PublishSuggestionResult> {
    const userId = await currentUserId();
    if (!userId) return { ok: false, error: 'Inicia sesión para publicar.' };

    const clean = {
        title: String(suggestion?.title ?? '').trim(),
        description: String(suggestion?.description ?? '').trim(),
        category: suggestion?.category,
    };
    if (!isValidSuggestion(clean)) {
        return { ok: false, error: 'Esta idea no es válida. Usa «Editar antes de publicar».' };
    }

    const existing = await prisma.service.findMany({
        where: { providerId: userId },
        select: { id: true, title: true },
    });
    const duplicate = existing.find((s) => normalizeText(s.title.trim()) === normalizeText(clean.title));
    if (duplicate) {
        return { ok: false, error: 'Ya tienes un servicio con este título.', serviceId: duplicate.id };
    }
    if (!(await consumeRateLimit(userId, 'publish'))) {
        return { ok: false, error: RATE_LIMIT_MESSAGES.publish };
    }

    const service = await prisma.service.create({
        data: {
            title: clean.title,
            description: clean.description,
            category: clean.category,
            hoursCost: SUGGESTION_HOURS,
            modality: 'ONLINE',
            status: 'ACTIVE',
            providerId: userId,
        },
        select: { id: true },
    });

    revalidatePath('/');
    revalidatePath('/profile');
    revalidatePath(`/users/${userId}`);
    return { ok: true, serviceId: service.id };
}
