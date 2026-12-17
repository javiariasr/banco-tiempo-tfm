import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { GEMINI_MODELS, GEMINI_TIMEOUTS, GeminiTimeoutError, ai, generateWithFallback } from '@/lib/gemini';
import { summarizeProviderReputation } from '@/app/services/[id]/ai-reputation';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createUser } from '../helpers/factories';

/**
 * Hito 11.4: ninguna petición a Gemini se queda esperando sin límite. Nunca
 * se llama al servicio real: generateContent está sustituido en cada prueba.
 */
type Call = GenerateContentParameters;

/** Gemini que no contesta: solo termina cuando le cortan la petición */
function hangs(call: Call): Promise<GenerateContentResponse> {
    return new Promise((_, reject) => {
        call.config?.abortSignal?.addEventListener('abort', () => reject(new Error('This operation was aborted')));
    });
}

const answer = (text: string) => ({ text }) as GenerateContentResponse;
const fast = { perModelMs: 60, totalMs: 1_000 };

function mockGemini(impl: (call: Call) => Promise<GenerateContentResponse>) {
    return vi.spyOn(ai.models, 'generateContent').mockImplementation(impl);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Tiempos máximos de Gemini', () => {
    it('corta cada modelo que no contesta y prueba el siguiente', async () => {
        const spy = mockGemini(hangs);
        const started = Date.now();
        await expect(generateWithFallback({ contents: 'hola' }, fast)).rejects.toBeInstanceOf(GeminiTimeoutError);
        expect(spy.mock.calls.map(([call]) => call.model)).toEqual(GEMINI_MODELS);
        expect(Date.now() - started).toBeLessThan(800);
    });

    it('respeta el máximo total aunque queden modelos de reserva', async () => {
        const spy = mockGemini(hangs);
        await expect(generateWithFallback({ contents: 'hola' }, { perModelMs: 100, totalMs: 150 })).rejects.toBeInstanceOf(
            GeminiTimeoutError
        );
        expect(spy).toHaveBeenCalledTimes(2);
    });

    it('si un modelo está saturado, usa el siguiente', async () => {
        let calls = 0;
        const spy = mockGemini(async () => {
            calls += 1;
            if (calls === 1) throw new Error('{"error":{"code":503,"message":"overloaded"}}');
            return answer('respuesta');
        });
        const response = await generateWithFallback({ contents: 'hola' }, fast);
        expect(response.text).toBe('respuesta');
        expect(spy.mock.calls.map(([call]) => call.model)).toEqual(GEMINI_MODELS.slice(0, 2));
        expect(spy.mock.calls[1][0].config?.abortSignal).toBeInstanceOf(AbortSignal);
    });

    it('un error que no es de saturación se devuelve sin probar más modelos', async () => {
        const spy = mockGemini(async () => {
            throw new Error('API key not valid');
        });
        await expect(generateWithFallback({ contents: 'hola' }, fast)).rejects.toThrow('API key not valid');
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it('respeta el límite propio de quien llama y no prueba más modelos', async () => {
        const spy = mockGemini(hangs);
        const params = { contents: 'hola', config: { abortSignal: AbortSignal.timeout(40) } };
        await expect(generateWithFallback(params, { perModelMs: 5_000, totalMs: 5_000 })).rejects.toBeInstanceOf(
            GeminiTimeoutError
        );
        expect(spy).toHaveBeenCalledTimes(1);
    });
});

describe('Resumen de opiniones con IA', () => {
    async function providerWithReviews() {
        const provider = await createUser();
        for (let i = 0; i < 3; i++) {
            const author = await createUser();
            const service = await prisma.service.create({
                data: { title: `Servicio ${i}`, description: 'Descripción de prueba', category: 'Otros', hoursCost: 1, providerId: provider.id },
            });
            const exchange = await prisma.exchange.create({
                data: { serviceId: service.id, requesterId: author.id, providerId: provider.id, hoursAmount: 1, status: 'COMPLETED' },
            });
            await prisma.review.create({
                data: { exchangeId: exchange.id, authorId: author.id, targetId: provider.id, rating: 5, comment: 'Muy bien' },
            });
        }
        return provider;
    }

    it('sin sesión no llama a Gemini', async () => {
        const spy = mockGemini(async () => answer('no debería llegar'));
        const provider = await providerWithReviews();
        actAs(null);
        expect(await summarizeProviderReputation(provider.id)).toEqual({
            error: 'Inicia sesión para ver el resumen de opiniones.',
        });
        expect(spy).not.toHaveBeenCalled();
    });

    it('con sesión, si Gemini no contesta, avisa en lugar de quedarse esperando', async () => {
        const saved = { ...GEMINI_TIMEOUTS };
        Object.assign(GEMINI_TIMEOUTS, fast);
        try {
            mockGemini(hangs);
            const provider = await providerWithReviews();
            actAs(await createUser());
            const result = await summarizeProviderReputation(provider.id);
            expect(result.error).toMatch(/Gemini/);
        } finally {
            Object.assign(GEMINI_TIMEOUTS, saved);
        }
    });
});
