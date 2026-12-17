import { Type } from '@google/genai';
import { prisma } from '@/lib/prisma';
import { generateWithFallback } from '@/lib/gemini';
import { SERVICE_CATEGORIES } from '@/lib/service-form';
import { consumeRateLimit } from '@/lib/rate-limit';
import {
    SUGGESTION_COUNT,
    SUGGESTION_DESCRIPTION_MAX,
    fallbackSuggestions,
    isValidSuggestion,
    normalizeText,
    type ServiceSuggestion,
} from '@/lib/service-suggestions-shared';

// Gemini puede tardar más de un minuto. Pasado este tiempo, contando los modelos
// de reserva, se enseñan las ideas por palabras clave.
const AI_TIMEOUT_MS = 8_000;

export type SuggestionsResult = {
    suggestions: ServiceSuggestion[];
    /** «ai» si las ha propuesto Gemini; «fallback» si son las de reserva */
    source: 'ai' | 'fallback';
};

/**
 * Ideas de servicio según el perfil (Hito 7.1). Gemini propone tres a partir
 * de la universidad, el centro y la bio, con un esquema JSON estricto. Si
 * falla, tarda demasiado, no hay clave o no devuelve tres ideas válidas, se usan las de reserva
 * por palabras clave. Nunca repite un título que la persona ya tenga publicado
 * ni los de `seen` (las ideas que ya ha visto al pulsar «Otras ideas»).
 */
export async function getSuggestedServicesForUser(userId: string, seen: string[] = []): Promise<SuggestionsResult> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            bio: true,
            universityOrArea: true,
            university: { select: { name: true } },
            campusCenter: { select: { name: true } },
            servicesOffered: { select: { title: true } },
        },
    });

    const ownTitles = user?.servicesOffered.map((s) => s.title) ?? [];
    const exclude = [...ownTitles, ...seen].slice(0, 40);
    const profileText = [user?.campusCenter?.name, user?.university?.name, user?.universityOrArea, user?.bio]
        .filter(Boolean)
        .join(' · ');

    const fallback = (): SuggestionsResult => ({ suggestions: fallbackSuggestions(profileText, exclude), source: 'fallback' });

    if (!process.env.GEMINI_API_KEY) return fallback();
    // Sin cupo de IA no hay error: se enseñan las ideas por palabras clave
    if (!(await consumeRateLimit(userId, 'ai'))) return fallback();

    try {
        const response = await generateWithFallback({
            contents: `Eres un asistente de ChronoShare, un banco de tiempo universitario: los estudiantes intercambian ayuda por horas (1 hora de ayuda = 1 hora en el monedero).
Propón exactamente ${SUGGESTION_COUNT} servicios distintos que esta persona podría ofrecer, de 1 hora y en línea, a partir de su perfil:
- Universidad: ${user?.university?.name ?? 'no indicada'}
- Centro o facultad: ${user?.campusCenter?.name ?? user?.universityOrArea ?? 'no indicado'}
- Bio: ${user?.bio?.trim() || 'no ha escrito bio'}

Reglas:
- Español de España, tono cercano. Servicios realistas para un estudiante, sin titulación profesional (nada sanitario, legal ni financiero de riesgo).
- title: entre 10 y 70 caracteres, sin emojis.
- description: 1 o 2 frases (máximo ${SUGGESTION_DESCRIPTION_MAX} caracteres) que digan qué incluye la hora y para quién es.
- category: una de ${SERVICE_CATEGORIES.join(', ')}.
- Que las tres ideas sean variadas.${exclude.length ? `\n- No repitas ni parafrasees estos títulos: ${exclude.map((t) => `«${t}»`).join(', ')}.` : ''}`,
            config: {
                abortSignal: AbortSignal.timeout(AI_TIMEOUT_MS),
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.ARRAY,
                    minItems: String(SUGGESTION_COUNT),
                    maxItems: String(SUGGESTION_COUNT),
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            description: { type: Type.STRING },
                            category: { type: Type.STRING, enum: [...SERVICE_CATEGORIES] },
                        },
                        required: ['title', 'description', 'category'],
                    },
                },
            },
        });

        const raw: unknown = JSON.parse(response.text ?? '[]');
        const excluded = new Set(exclude.map(normalizeText));
        const valid = (Array.isArray(raw) ? raw : [])
            .map((s: Partial<ServiceSuggestion>) => ({
                title: String(s?.title ?? '').trim(),
                description: String(s?.description ?? '').trim().slice(0, SUGGESTION_DESCRIPTION_MAX),
                category: s?.category,
            }))
            .filter(isValidSuggestion)
            .filter((s) => !excluded.has(normalizeText(s.title)));

        // Sin duplicados entre sí
        const unique = valid.filter((s, i) => valid.findIndex((o) => normalizeText(o.title) === normalizeText(s.title)) === i);
        if (unique.length < SUGGESTION_COUNT) return fallback();

        return { suggestions: unique.slice(0, SUGGESTION_COUNT), source: 'ai' };
    } catch (err) {
        console.error('Error proponiendo ideas de servicio con Gemini:', err);
        return fallback();
    }
}
