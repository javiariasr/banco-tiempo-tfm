import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendMessage } from '@/app/exchanges/[id]/actions';
import { createService } from '@/app/services/new/actions';
import { createWorkshop } from '@/app/workshops/actions';
import { createReport } from '@/app/reports/actions';
import { generateServiceWithAI } from '@/app/services/new/ai-actions';
import { getSuggestedServicesForUser } from '@/lib/service-suggestions';
import { anonymizeAccount } from '@/lib/account-deletion';
import { ai } from '@/lib/gemini';
import { prisma } from '@/lib/prisma';
import { RATE_LIMITS, RATE_LIMIT_MESSAGES, consumeRateLimit, type RateLimitAction } from '@/lib/rate-limit';
import { actAs } from '../helpers/session';
import { createService as createServiceRow, createUser } from '../helpers/factories';
import { redirectOf } from '../helpers/assertions';
import { setupExchange } from '../helpers/exchanges';

/** Hito 11.5: límites de uso por persona */
function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

const errorOf = (target: string) => decodeURIComponent(target.split('error=')[1]?.split('&')[0] ?? '');

/** Gasta todo el cupo de una acción, como si se hubiera usado hace un momento */
async function useUp(userId: string, action: RateLimitAction) {
    await prisma.rateLimitEvent.createMany({
        data: Array.from({ length: RATE_LIMITS[action].max }, () => ({ userId, action })),
    });
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Cupo por persona y acción', () => {
    it('deja pasar hasta el máximo y frena el siguiente', async () => {
        const user = await createUser();
        const { max } = RATE_LIMITS.report;
        const results: boolean[] = [];
        for (let i = 0; i <= max; i++) results.push(await consumeRateLimit(user.id, 'report'));
        expect(results.filter(Boolean)).toHaveLength(max);
        expect(results.at(-1)).toBe(false);
    });

    it('cada persona y cada acción tienen su propio cupo', async () => {
        const a = await createUser();
        const b = await createUser();
        await useUp(a.id, 'report');
        expect(await consumeRateLimit(a.id, 'report')).toBe(false);
        expect(await consumeRateLimit(a.id, 'publish')).toBe(true);
        expect(await consumeRateLimit(b.id, 'report')).toBe(true);
    });

    it('los usos antiguos no cuentan y se borran al registrar otro', async () => {
        const user = await createUser();
        const old = new Date(Date.now() - RATE_LIMITS.report.windowMs - 1_000);
        await prisma.rateLimitEvent.createMany({
            data: Array.from({ length: RATE_LIMITS.report.max }, () => ({ userId: user.id, action: 'report', createdAt: old })),
        });
        expect(await consumeRateLimit(user.id, 'report')).toBe(true);
        expect(await prisma.rateLimitEvent.count({ where: { userId: user.id } })).toBe(1);
    });

    it('con muchas peticiones a la vez no se pasa del máximo', async () => {
        const user = await createUser();
        const { max } = RATE_LIMITS.publish;
        const results = await Promise.all(Array.from({ length: max + 5 }, () => consumeRateLimit(user.id, 'publish')));
        expect(results.filter(Boolean)).toHaveLength(max);
        expect(await prisma.rateLimitEvent.count({ where: { userId: user.id, action: 'publish' } })).toBe(max);
    });
});

describe('Acciones limitadas', () => {
    it('chat: sin cupo no guarda el mensaje y explica por qué', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await useUp(requester.id, 'chatMessage');
        const target = await redirectOf(sendMessage(exchangeId, form({ content: 'Hola' })));
        expect(target).toBe(`/exchanges/${exchangeId}?error=${encodeURIComponent(RATE_LIMIT_MESSAGES.chatMessage)}`);
        expect(await prisma.message.count({ where: { exchangeId } })).toBe(0);
    });

    it('publicar: servicios y talleres comparten el cupo', async () => {
        const user = await createUser();
        actAs(user);
        const service = { title: 'Clases de guitarra', description: 'Acordes básicos y ritmo para empezar.', category: 'Otros', modality: 'ONLINE', hoursCost: '1' };

        await prisma.rateLimitEvent.createMany({
            data: Array.from({ length: RATE_LIMITS.publish.max - 1 }, () => ({ userId: user.id, action: 'publish' })),
        });
        expect(await redirectOf(createService({ errors: {} }, form(service)))).toMatch(/^\/services\/.+\?created=1$/);

        const workshop = {
            title: 'Introducción a Git',
            description: 'Ramas, commits y pull requests con ejemplos prácticos.',
            category: 'Tecnología',
            modality: 'ONLINE',
            durationHours: '1.5',
            maxParticipants: '8',
            scheduledAtIso: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        };
        expect(await createWorkshop({ errors: {} }, form(workshop))).toEqual({ errors: {}, message: RATE_LIMIT_MESSAGES.publish });
        expect(await createService({ errors: {} }, form(service))).toEqual({ errors: {}, message: RATE_LIMIT_MESSAGES.publish });
        expect(await prisma.service.count({ where: { providerId: user.id } })).toBe(1);
        expect(await prisma.workshop.count()).toBe(0);
    });

    it('denuncias: sin cupo no se crea la denuncia', async () => {
        const reporter = await createUser();
        const service = await createServiceRow(await createUser());
        actAs(reporter);
        await useUp(reporter.id, 'report');
        expect(errorOf(await redirectOf(createReport('service', service.id, form({ reason: 'SPAM' }))))).toBe(
            RATE_LIMIT_MESSAGES.report
        );
        expect(await prisma.report.count()).toBe(0);
    });

    it('asistente de IA: sin cupo no llama a Gemini', async () => {
        const spy = vi.spyOn(ai.models, 'generateContent');
        const user = await createUser();
        actAs(user);
        await useUp(user.id, 'ai');
        expect(await generateServiceWithAI('Clases de guitarra para principiantes')).toEqual({ error: RATE_LIMIT_MESSAGES.ai });
        expect(spy).not.toHaveBeenCalled();
    });

    it('ideas de servicio: sin cupo de IA se enseñan las de reserva, sin error', async () => {
        const spy = vi.spyOn(ai.models, 'generateContent');
        vi.stubEnv('GEMINI_API_KEY', 'clave-de-pruebas');
        try {
            const user = await createUser();
            await useUp(user.id, 'ai');
            const result = await getSuggestedServicesForUser(user.id);
            expect(result.source).toBe('fallback');
            expect(result.suggestions.length).toBeGreaterThan(0);
            expect(spy).not.toHaveBeenCalled();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('al borrar la cuenta se borran también sus usos', async () => {
        const user = await createUser();
        await useUp(user.id, 'ai');
        await anonymizeAccount(user.id);
        expect(await prisma.rateLimitEvent.count({ where: { userId: user.id } })).toBe(0);
    });
});
