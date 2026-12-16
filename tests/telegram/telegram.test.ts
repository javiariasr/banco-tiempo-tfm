import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExchangeStatus, MessageType, NotificationType } from '@prisma/client';
import {
    generateTelegramLinkToken,
    unlinkTelegram,
    updateTelegramPreferences,
} from '@/app/profile/telegram-actions';
import { proposeSchedule } from '@/app/exchanges/[id]/actions';
import { requestExchange } from '@/app/services/[id]/actions';
import { dispatchNotificationToTelegram, failedBeforeConnecting, withoutLocalUrlButtons } from '@/lib/telegram';
import { hashLinkToken } from '@/lib/telegram-updates';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { afterCallbacks } from '../helpers/after';
import { createService, createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { exchangeOf, setupExchange } from '../helpers/exchanges';
import { buttonUpdate, captureTelegram, postToWebhook, textUpdate, type SentToTelegram } from '../helpers/telegram';

let telegram: { sent: SentToTelegram[]; restore: () => void };
beforeEach(() => {
    telegram = captureTelegram();
});
afterEach(() => {
    telegram.restore();
    vi.useRealTimers();
});

const sentTexts = () => telegram.sent.filter((s) => s.method === 'sendMessage').map((s) => s.payload.text as string);
const answers = () => telegram.sent.filter((s) => s.method === 'answerCallbackQuery').map((s) => s.payload.text);
const edits = () => telegram.sent.filter((s) => s.method === 'editMessageText').map((s) => s.payload.text as string);

/** Cuenta con Telegram ya vinculado al chat `chatId` */
async function linkedUser(chatId: number, extra: Parameters<typeof createUser>[0] = {}) {
    return createUser({ telegramChatId: String(chatId), ...extra });
}

/* ------------------------------------------------------------------ */
/* Webhook                                                             */
/* ------------------------------------------------------------------ */

describe('Webhook', () => {
    it('rechaza las peticiones sin la cabecera secreta o con otra', async () => {
        const user = await linkedUser(500);
        for (const secret of [null, '', 'otro-secreto', 'secreto-de-pruebaz']) {
            const response = await postToWebhook(textUpdate(500, '/stop'), secret);
            expect(response.status).toBe(401);
        }
        // No se ha procesado nada
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBe('500');
        expect(telegram.sent).toEqual([]);
    });

    it('con la cabecera correcta procesa la actualización y responde 200', async () => {
        const response = await postToWebhook(textUpdate(500, 'hola'));
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ ok: true });
        expect(sentTexts()[0]).toContain('Soy el bot de avisos de ChronoShare.');
    });

    it('responde 200 a un cuerpo que no es JSON, para que Telegram no reintente', async () => {
        const response = await postToWebhook('esto no es json');
        expect(response.status).toBe(200);
        expect(telegram.sent).toEqual([]);
    });

    it('sin secreto configurado en el servidor no acepta nada', async () => {
        const saved = process.env.TELEGRAM_WEBHOOK_SECRET;
        process.env.TELEGRAM_WEBHOOK_SECRET = '';
        try {
            const response = await postToWebhook(textUpdate(500, 'hola'), '');
            expect(response.status).toBe(500);
        } finally {
            process.env.TELEGRAM_WEBHOOK_SECRET = saved;
        }
        expect(telegram.sent).toEqual([]);
    });
});

/* ------------------------------------------------------------------ */
/* Vinculación y /stop                                                 */
/* ------------------------------------------------------------------ */

describe('Vincular la cuenta', () => {
    it('el enlace del perfil vincula el chat y solo sirve una vez', async () => {
        const user = await createUser({ name: 'Ana Prueba' });
        actAs(user);
        const link = await generateTelegramLinkToken();
        if ('error' in link) throw new Error(link.error);
        expect(link.url).toBe(`https://t.me/chronoshare_simulado_bot?start=${link.token}`);
        const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(stored.telegramLinkTokenHash).toBe(hashLinkToken(link.token));
        expect(stored.telegramLinkExpires!.getTime() - Date.now()).toBeGreaterThan(29 * 60_000);

        await postToWebhook(textUpdate(4242, `/start ${link.token}`));
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
            telegramChatId: '4242',
            telegramLinkTokenHash: null,
            telegramLinkExpires: null,
        });
        expect(sentTexts()[0]).toMatch(/^Cuenta conectada, Ana Prueba\./);

        // Otro chat con el mismo enlace: ya no vale
        await postToWebhook(textUpdate(9999, `/start ${link.token}`));
        expect(sentTexts()[1]).toBe(
            'El enlace no es válido o ha caducado (dura 30 minutos). Genera uno nuevo desde tu perfil de ChronoShare.'
        );
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBe('4242');
    });

    it('un enlace caducado no vincula', async () => {
        const user = await createUser();
        actAs(user);
        const link = await generateTelegramLinkToken();
        if ('error' in link) throw new Error(link.error);
        await prisma.user.update({ where: { id: user.id }, data: { telegramLinkExpires: new Date(Date.now() - 1000) } });
        await postToWebhook(textUpdate(4242, `/start ${link.token}`));
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBeNull();
        expect(sentTexts()[0]).toMatch(/^El enlace no es válido o ha caducado/);
    });

    it('un chat solo queda vinculado a una cuenta', async () => {
        const before = await linkedUser(4242);
        const user = await createUser();
        actAs(user);
        const link = await generateTelegramLinkToken();
        if ('error' in link) throw new Error(link.error);
        await postToWebhook(textUpdate(4242, `/start ${link.token}`));
        expect((await prisma.user.findUniqueOrThrow({ where: { id: before.id } })).telegramChatId).toBeNull();
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBe('4242');
    });

    it('ignora los grupos', async () => {
        const user = await createUser();
        actAs(user);
        const link = await generateTelegramLinkToken();
        if ('error' in link) throw new Error(link.error);
        await postToWebhook(textUpdate(-100123, `/start ${link.token}`, 'group'));
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBeNull();
        expect(telegram.sent).toEqual([]);
    });

    it('sin sesión no se genera enlace', async () => {
        expect(await generateTelegramLinkToken()).toEqual({ error: 'Inicia sesión para conectar Telegram.' });
    });
});

describe('Desvincular', () => {
    it('/stop desvincula y lo confirma; repetirlo avisa de que no estaba vinculado', async () => {
        const user = await linkedUser(4242);
        await postToWebhook(textUpdate(4242, '/stop'));
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBeNull();
        await postToWebhook(textUpdate(4242, '/stop'));
        expect(sentTexts()).toEqual([
            'Listo: he desvinculado tu cuenta y no te enviaré más avisos. Puedes volver a conectarla desde tu perfil cuando quieras.',
            'Este chat no estaba vinculado a ninguna cuenta.',
        ]);
    });

    it('desconectar desde el perfil borra el chat y despide por Telegram', async () => {
        const user = await linkedUser(4242);
        actAs(user);
        await unlinkTelegram();
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).telegramChatId).toBeNull();
        expect(telegram.sent).toEqual([
            {
                method: 'sendMessage',
                payload: expect.objectContaining({
                    chat_id: '4242',
                    text: 'Has desconectado Telegram desde tu perfil de ChronoShare. No te enviaré más avisos.',
                }),
            },
        ]);
    });
});

/* ------------------------------------------------------------------ */
/* Envío de avisos                                                     */
/* ------------------------------------------------------------------ */

describe('Avisos por Telegram', () => {
    it('una solicitud nueva se deja para después de responder y llega con los botones Aceptar y Rechazar', async () => {
        const provider = await linkedUser(2222);
        const { exchangeId } = await setupExchangeFor(provider);
        // Se programa con after(): no se envía dentro de la transacción
        expect(afterCallbacks.length).toBeGreaterThan(0);
        expect(telegram.sent).toEqual([]);

        const notification = await prisma.notification.findFirstOrThrow({
            where: { userId: provider.id, type: NotificationType.EXCHANGE_REQUESTED },
        });
        expect(await dispatchNotificationToTelegram(notification.id)).toBe('sent');
        const [message] = telegram.sent;
        expect(message.payload.chat_id).toBe('2222');
        expect(message.payload.text).toBe(`${notification.title}\n\n${notification.body}`);
        expect(message.payload.reply_markup).toEqual({
            inline_keyboard: [
                [
                    { text: 'Aceptar', callback_data: `ex_accept:${exchangeId}` },
                    { text: 'Rechazar', callback_data: `ex_reject:${exchangeId}` },
                ],
                [{ text: 'Abrir en ChronoShare', url: `http://localhost:3000/exchanges/${exchangeId}` }],
            ],
        });
    });

    it('no se envía sin Telegram vinculado, con los avisos desactivados o a una cuenta borrada', async () => {
        const users = [
            await createUser(),
            await linkedUser(1, { telegramNotifyEvents: false }),
            await linkedUser(2, { isAnonymized: true }),
        ];
        for (const user of users) {
            const n = await prisma.notification.create({
                data: { userId: user.id, type: NotificationType.NEW_MESSAGE, title: 'Hola', body: 'Texto' },
            });
            expect(await dispatchNotificationToTelegram(n.id)).toBe('skipped');
        }
        // Un aviso cuya transacción se deshizo no existe y tampoco se envía
        expect(await dispatchNotificationToTelegram('no-existe')).toBe('skipped');
        expect(telegram.sent).toEqual([]);
    });

    it('respeta las horas de silencio (hora de Madrid) y el aviso sigue en la campana', async () => {
        const user = await linkedUser(3333, { telegramQuietStartHour: 22, telegramQuietEndHour: 8 });
        const n = await prisma.notification.create({
            data: { userId: user.id, type: NotificationType.NEW_MESSAGE, title: 'Hola', body: 'Texto' },
        });
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-16T23:30:00Z')); // 00:30 en Madrid
        expect(await dispatchNotificationToTelegram(n.id)).toBe('skipped');
        vi.setSystemTime(new Date('2026-12-17T07:00:00Z')); // 08:00 en Madrid: ya no es silencio
        expect(await dispatchNotificationToTelegram(n.id)).toBe('sent');
        vi.useRealTimers();
        expect(telegram.sent).toHaveLength(1);
        expect(await prisma.notification.count({ where: { id: n.id } })).toBe(1);
    });

    it('guarda las preferencias y valida la franja de silencio', async () => {
        const user = await linkedUser(3333);
        actAs(user);
        const base = { notifyEvents: true, weeklyDigest: false, quietEnabled: true };
        expect(await updateTelegramPreferences({ ...base, quietStart: 19, quietEnd: 8 })).toEqual({
            ok: false,
            error: 'El margen de horas quietas no puede superar las 12 horas seguidas.',
        });
        expect(await updateTelegramPreferences({ ...base, quietStart: 22, quietEnd: 8 })).toEqual({ ok: true });
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
            telegramWeeklyDigest: false,
            telegramQuietStartHour: 22,
            telegramQuietEndHour: 8,
        });
        expect(await updateTelegramPreferences({ ...base, quietEnabled: false, quietStart: 0, quietEnd: 0 })).toEqual({ ok: true });
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
            telegramQuietStartHour: null,
            telegramQuietEndHour: null,
        });
    });
});

/* ------------------------------------------------------------------ */
/* Botones                                                             */
/* ------------------------------------------------------------------ */

async function setupExchangeFor(provider: { id: string }) {
    const requester = await createUser();
    const service = await createService(provider);
    actAs(requester);
    const exchangeId = (await redirectOf(requestExchange(service.id))).replace('/exchanges/', '');
    actAs(null);
    return { requester, exchangeId };
}

describe('Botones Aceptar y Rechazar', () => {
    it('Aceptar acepta la solicitud, responde y quita los botones', async () => {
        const provider = await linkedUser(2222);
        const { requester, exchangeId } = await setupExchangeFor(provider);
        await postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`));
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
        expect(answers()).toEqual(['Solicitud aceptada desde Telegram.']);
        expect(edits()).toEqual(['Nueva solicitud de intercambio\n\nSolicitud aceptada desde Telegram.']);
        const edit = telegram.sent.find((s) => s.method === 'editMessageText')!;
        expect(edit.payload.reply_markup).toEqual({
            inline_keyboard: [[{ text: 'Abrir en ChronoShare', url: `http://localhost:3000/exchanges/${exchangeId}` }]],
        });
        expect(
            await prisma.notification.count({ where: { userId: requester.id, type: NotificationType.EXCHANGE_ACCEPTED } })
        ).toBe(1);
    });

    it('pulsar dos veces Aceptar: la segunda explica que ya no está pendiente', async () => {
        const provider = await linkedUser(2222);
        const { exchangeId } = await setupExchangeFor(provider);
        await postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`));
        await postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`));
        expect(answers()).toEqual(['Solicitud aceptada desde Telegram.', 'Esta solicitud ya no está pendiente.']);
        expect(edits()[1]).toBe('Nueva solicitud de intercambio\n\nNo se ha podido: Esta solicitud ya no está pendiente.');
    });

    it('dos pulsaciones a la vez aceptan una sola vez', async () => {
        const provider = await linkedUser(2222);
        const { requester, exchangeId } = await setupExchangeFor(provider);
        await Promise.all([
            postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`)),
            postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`)),
        ]);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
        expect(answers().filter((a) => a === 'Solicitud aceptada desde Telegram.')).toHaveLength(1);
        expect(
            await prisma.notification.count({ where: { userId: requester.id, type: NotificationType.EXCHANGE_ACCEPTED } })
        ).toBe(1);
    });

    it('Rechazar cancela y devuelve las horas', async () => {
        const provider = await linkedUser(2222);
        const { requester, exchangeId } = await setupExchangeFor(provider);
        await postToWebhook(buttonUpdate(2222, `ex_reject:${exchangeId}`));
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.CANCELLED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(answers()).toEqual(['Solicitud rechazada desde Telegram. Se han devuelto las horas a quien la pidió.']);
        await expectLedgerBalanced();
    });

    it('Rechazar después de aceptar no cancela el intercambio', async () => {
        const provider = await linkedUser(2222);
        const { requester, exchangeId } = await setupExchangeFor(provider);
        await postToWebhook(buttonUpdate(2222, `ex_accept:${exchangeId}`));
        await postToWebhook(buttonUpdate(2222, `ex_reject:${exchangeId}`));
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
        expect(answers()[1]).toBe('Esta solicitud ya no está pendiente.');
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 4, heldHours: 1 });
    });

    it('pulsar Aceptar y Rechazar a la vez deja un solo resultado y las horas cuadran', async () => {
        for (let i = 0; i < 4; i++) {
            const provider = await linkedUser(3000 + i);
            const { exchangeId } = await setupExchangeFor(provider);
            await Promise.all([
                postToWebhook(buttonUpdate(3000 + i, `ex_accept:${exchangeId}`)),
                postToWebhook(buttonUpdate(3000 + i, `ex_reject:${exchangeId}`)),
            ]);
            expect([ExchangeStatus.ACCEPTED, ExchangeStatus.CANCELLED]).toContain((await exchangeOf(exchangeId)).status);
        }
        await expectLedgerBalanced();
    });

    it('solo responde a quien presta el servicio y con un Telegram vinculado', async () => {
        const provider = await linkedUser(2222);
        const { requester, exchangeId } = await setupExchangeFor(provider);
        await prisma.user.update({ where: { id: requester.id }, data: { telegramChatId: '5555' } });
        const stranger = await linkedUser(6666);

        await postToWebhook(buttonUpdate(5555, `ex_reject:${exchangeId}`));
        await postToWebhook(buttonUpdate(6666, `ex_accept:${exchangeId}`));
        await postToWebhook(buttonUpdate(7777, `ex_accept:${exchangeId}`));
        await postToWebhook(buttonUpdate(2222, 'borrar_todo:x'));
        expect(answers()).toEqual([
            'No puedes rechazar esta solicitud.',
            'No puedes aceptar esta solicitud.',
            'Este Telegram no está vinculado a ninguna cuenta de ChronoShare.',
            'Acción desconocida.',
        ]);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.PENDING);
        expect(stranger.id).not.toBe(provider.id);
    });
});

describe('Botones de horario', () => {
    it('la propuesta llega con un botón por hueco y pulsar uno fija la fecha', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        await prisma.user.update({ where: { id: provider.id }, data: { telegramChatId: '8888' } });
        const base = Math.floor(Date.now() / 60_000) * 60_000;
        const slots = [1, 2].map((d) => new Date(base + d * 86_400_000).toISOString());
        actAs(requester);
        expect(await proposeSchedule(exchangeId, slots)).toEqual({ ok: true });

        const notification = await prisma.notification.findFirstOrThrow({
            where: { userId: provider.id, type: NotificationType.SCHEDULE_PROPOSED },
        });
        await dispatchNotificationToTelegram(notification.id);
        const proposal = await prisma.message.findFirstOrThrow({ where: { exchangeId, type: MessageType.SCHEDULE_PROPOSAL } });
        const keyboard = (telegram.sent[0].payload.reply_markup as { inline_keyboard: { callback_data?: string }[][] })
            .inline_keyboard;
        expect(keyboard.slice(0, 2).map((row) => row[0].callback_data)).toEqual([
            `slot_pick:${proposal.id}:0`,
            `slot_pick:${proposal.id}:1`,
        ]);

        await postToWebhook(buttonUpdate(8888, `slot_pick:${proposal.id}:1`));
        expect((await exchangeOf(exchangeId)).scheduledAt?.toISOString()).toBe(slots[1]);
        expect(answers()[0]).toMatch(/^Horario aceptado desde Telegram: /);

        // Segunda pulsación: la propuesta ya no está pendiente
        await postToWebhook(buttonUpdate(8888, `slot_pick:${proposal.id}:0`));
        expect(answers()[1]).toBe('Esta propuesta ya no está pendiente.');
        expect((await exchangeOf(exchangeId)).scheduledAt?.toISOString()).toBe(slots[1]);
    });

    it('un hueco que no existe se rechaza', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        await prisma.user.update({ where: { id: provider.id }, data: { telegramChatId: '8888' } });
        actAs(requester);
        await proposeSchedule(exchangeId, [new Date(Date.now() + 86_400_000).toISOString()]);
        const proposal = await prisma.message.findFirstOrThrow({ where: { exchangeId, type: MessageType.SCHEDULE_PROPOSAL } });
        await postToWebhook(buttonUpdate(8888, `slot_pick:${proposal.id}:5`));
        expect(answers()).toEqual(['Ese hueco ya no existe.']);
        expect((await exchangeOf(exchangeId)).scheduledAt).toBeNull();
    });
});

/* ------------------------------------------------------------------ */
/* Utilidades del cliente de Telegram                                  */
/* ------------------------------------------------------------------ */

describe('Cliente de Telegram', () => {
    it('quita los botones de enlace a localhost, que Telegram rechaza, y conserva los de acción', () => {
        expect(
            withoutLocalUrlButtons({
                chat_id: '1',
                reply_markup: {
                    inline_keyboard: [
                        [{ text: 'Aceptar', callback_data: 'ex_accept:1' }],
                        [{ text: 'Abrir', url: 'http://localhost:3000/exchanges/1' }],
                        [{ text: 'Abrir', url: 'http://127.0.0.1:3000/x' }],
                    ],
                },
            })
        ).toEqual({ chat_id: '1', reply_markup: { inline_keyboard: [[{ text: 'Aceptar', callback_data: 'ex_accept:1' }]] } });
        expect(
            withoutLocalUrlButtons({ chat_id: '1', reply_markup: { inline_keyboard: [[{ text: 'Abrir', url: 'http://localhost/x' }]] } })
        ).toEqual({ chat_id: '1' });
        const publicUrl = { chat_id: '1', reply_markup: { inline_keyboard: [[{ text: 'Abrir', url: 'https://chronoshare.example/x' }]] } };
        expect(withoutLocalUrlButtons(publicUrl)).toEqual(publicUrl);
    });

    it('solo repite el envío si falló antes de conectar, para no duplicar mensajes', () => {
        expect(failedBeforeConnecting({ cause: { code: 'ENOTFOUND' } })).toBe(true);
        expect(failedBeforeConnecting({ cause: { syscall: 'connect' } })).toBe(true);
        expect(failedBeforeConnecting({ cause: { errors: [] } })).toBe(true);
        expect(failedBeforeConnecting({ cause: { code: 'ECONNRESET' } })).toBe(false);
        expect(failedBeforeConnecting(new Error('timeout'))).toBe(false);
        expect(failedBeforeConnecting(null)).toBe(false);
    });
});
