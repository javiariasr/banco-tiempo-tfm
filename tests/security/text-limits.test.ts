import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { completeExchange } from '@/app/exchanges/actions';
import { sendMessage, submitReview } from '@/app/exchanges/[id]/actions';
import { updateProfile } from '@/app/profile/actions';
import { signup } from '@/app/login/actions';
import { acceptWelcome } from '@/app/bienvenida/actions';
import { generateServiceWithAI } from '@/app/services/new/ai-actions';
import { prisma } from '@/lib/prisma';
import { PRIVACY_FIELD } from '@/lib/privacy';
import { TEXT_LIMITS } from '@/lib/text-limits';
import { actAs } from '../helpers/session';
import { createUser } from '../helpers/factories';
import { redirectOf } from '../helpers/assertions';
import { setupExchange } from '../helpers/exchanges';

/**
 * Hito 11.3: el servidor rechaza los textos que superan el máximo aunque la
 * petición se salte el maxLength del formulario.
 */
function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

const errorOf = (target: string) => decodeURIComponent(target.split('error=')[1]?.split('&')[0] ?? '');
const text = (length: number) => 'a'.repeat(length);

describe('Mensajes del chat', () => {
    it('guarda un mensaje del tamaño máximo y descarta uno más largo', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);

        await sendMessage(exchangeId, form({ content: text(TEXT_LIMITS.chatMessage + 1) }));
        expect(await prisma.message.count({ where: { exchangeId } })).toBe(0);

        await sendMessage(exchangeId, form({ content: text(TEXT_LIMITS.chatMessage) }));
        expect(await prisma.message.count({ where: { exchangeId } })).toBe(1);
    });
});

describe('Valoraciones', () => {
    it('descarta un comentario demasiado largo y acepta uno del tamaño máximo', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await completeExchange(exchangeId);

        await submitReview(exchangeId, form({ rating: '5', comment: text(TEXT_LIMITS.reviewComment + 1) }));
        expect(await prisma.review.count()).toBe(0);

        await submitReview(exchangeId, form({ rating: '5', comment: text(TEXT_LIMITS.reviewComment) }));
        expect(await prisma.review.count()).toBe(1);
    });
});

describe('Perfil', () => {
    it('rechaza nombre, presentación o zona demasiado largos sin guardar nada', async () => {
        const user = await createUser({ name: 'Nombre Original' });
        actAs(user);

        const cases: [Record<string, string>, string][] = [
            [{ name: text(TEXT_LIMITS.name + 1) }, `El nombre puede tener como mucho ${TEXT_LIMITS.name} caracteres.`],
            [{ name: 'Otro', bio: text(TEXT_LIMITS.bio + 1) }, `La presentación puede tener como mucho ${TEXT_LIMITS.bio} caracteres.`],
            [
                { name: 'Otro', universityOrArea: text(TEXT_LIMITS.area + 1) },
                `La universidad o zona puede tener como mucho ${TEXT_LIMITS.area} caracteres.`,
            ],
        ];
        for (const [values, message] of cases) {
            expect(errorOf(await redirectOf(updateProfile(form(values))))).toBe(message);
        }
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ name: 'Nombre Original' });

        const ok = { name: text(TEXT_LIMITS.name), bio: text(TEXT_LIMITS.bio), universityOrArea: text(TEXT_LIMITS.area) };
        expect(await redirectOf(updateProfile(form(ok)))).toBe('/profile?saved=1');
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
            name: ok.name,
            bio: ok.bio,
            universityOrArea: ok.universityOrArea,
        });
    });
});

describe('Alta de cuenta', () => {
    const valid = { name: 'Nueva Persona', email: 'nueva@pruebas.test', password: 'secreto123', [PRIVACY_FIELD]: 'on' };

    it('rechaza un nombre o una zona demasiado largos antes de crear nada', async () => {
        const extras: Record<string, string>[] = [{ name: text(TEXT_LIMITS.name + 1) }, { universityOrArea: text(TEXT_LIMITS.area + 1) }];
        for (const extra of extras) {
            const target = await redirectOf(signup(form({ ...valid, ...extra })));
            expect(target).toContain('/login?mode=signup&error=');
            expect(errorOf(target)).toContain(`como mucho ${TEXT_LIMITS.name} caracteres`);
        }
        expect(await prisma.user.count()).toBe(0);
    });

    it('recorta el nombre que llega de Google al máximo', async () => {
        const auth = { id: randomUUID(), email: 'google@pruebas.test', user_metadata: { full_name: `  ${text(200)}  ` } };
        actAs(auth);
        await redirectOf(acceptWelcome(form({ [PRIVACY_FIELD]: 'on' })));
        const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.id } });
        expect(user.name).toBe(text(TEXT_LIMITS.name));
    });
});

describe('Asistente de IA', () => {
    it('no envía a Gemini una idea demasiado larga', async () => {
        actAs(await createUser());
        expect(await generateServiceWithAI(text(TEXT_LIMITS.aiIdea + 1))).toEqual({
            error: `La idea puede tener como mucho ${TEXT_LIMITS.aiIdea} caracteres.`,
        });
    });
});
