import { GoogleGenAI, GenerateContentParameters } from '@google/genai';

if (!process.env.GEMINI_API_KEY) {
    console.warn('⚠️ Falta la variable de entorno GEMINI_API_KEY');
}

export const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});

export const GEMINI_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.8-flash-lite',
    'gemini-3.5-flash',
];

/**
 * Tiempos máximos (Hito 11.4). Gemini puede tardar más de un minuto en
 * responder; quien espera es una persona delante de un botón. Cada modelo
 * tiene un máximo y todos juntos, contando los de reserva, otro.
 */
export const GEMINI_TIMEOUTS = { perModelMs: 10_000, totalMs: 20_000 };

export class GeminiTimeoutError extends Error {
    constructor() {
        super('Gemini no ha respondido a tiempo');
        this.name = 'GeminiTimeoutError';
    }
}

export async function generateWithFallback(
    params: Omit<GenerateContentParameters, 'model'>,
    timeouts: { perModelMs: number; totalMs: number } = GEMINI_TIMEOUTS
) {
    let lastError: unknown = new GeminiTimeoutError();
    const deadline = Date.now() + timeouts.totalMs;
    // Quien llama puede traer su propio límite (las sugerencias usan 8 s)
    const callerSignal = params.config?.abortSignal;

    for (const model of GEMINI_MODELS) {
        const remaining = deadline - Date.now();
        if (remaining <= 0 || callerSignal?.aborted) break;
        const modelSignal = AbortSignal.timeout(Math.min(timeouts.perModelMs, remaining));
        const abortSignal = callerSignal ? AbortSignal.any([callerSignal, modelSignal]) : modelSignal;

        try {
            return await ai.models.generateContent({
                ...params,
                model,
                config: { ...params.config, abortSignal },
            });
        } catch (error: unknown) {
            if (callerSignal?.aborted) throw new GeminiTimeoutError();
            if (modelSignal.aborted) {
                // Este modelo no ha contestado a tiempo: se prueba el siguiente con lo que quede
                console.warn(`⚠️ Modelo ${model} sin respuesta a tiempo, probando fallback...`);
                lastError = new GeminiTimeoutError();
                continue;
            }
            lastError = error;
            const msg = error instanceof Error ? error.message : String(error);
            // Si es sobrecarga temporal (503) o cuota (429) o modelo no disponible (404), probamos el siguiente
            if (msg.includes('503') || msg.includes('429') || msg.includes('404')) {
                console.warn(`⚠️ Modelo ${model} no disponible temporalmente, probando fallback...`);
                continue;
            }
            throw error;
        }
    }

    throw lastError;
}