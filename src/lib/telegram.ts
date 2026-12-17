import net from 'node:net';
import { MessageType, NotificationType, ScheduleProposalStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { formatSlot, isSlotOpen } from '@/lib/schedule-proposal-shared';
import { isWithinQuietHours } from '@/lib/telegram-shared';

/**
 * Cliente de la API de bots de Telegram (Hito 7.5).
 *
 * Modo simulado: si falta TELEGRAM_BOT_TOKEN, no se llama a Telegram y cada
 * envío se escribe en la consola del servidor. Así se puede probar todo el
 * flujo (con `npm run telegram:simulate`) sin haber creado el bot.
 */

// Node solo espera 250 ms por cada dirección al conectar. Con Telegram a veces no
// basta y el mensaje se perdía; es un ajuste de todo el proceso, solo da margen.
net.setDefaultAutoSelectFamilyAttemptTimeout(3_000);

export type InlineButton = { text: string; callback_data: string } | { text: string; url: string };
export type InlineKeyboard = InlineButton[][];

export function isTelegramSimulated(): boolean {
    return !process.env.TELEGRAM_BOT_TOKEN?.trim();
}

/** Nombre del bot para el enlace t.me (sin @). null si no está configurado */
export function telegramBotUsername(): string | null {
    const name = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '');
    if (name) return name;
    // En modo simulado se usa un nombre ficticio para poder probar el flujo
    return isTelegramSimulated() ? 'chronoshare_simulado_bot' : null;
}

/** Dirección pública de la aplicación para los botones «Abrir en ChronoShare» */
export function appBaseUrl(): string {
    return (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}

type ApiResult = { ok: boolean; description?: string; result?: unknown };

/** Telegram rechaza los botones con enlace a localhost: el mensaje entero fallaría */
function isLocalUrl(url: string): boolean {
    try {
        const host = new URL(url).hostname;
        return host === 'localhost' || host === '0.0.0.0' || host.startsWith('127.') || host === '[::1]';
    } catch {
        return true;
    }
}

/**
 * Quita los botones de enlace a localhost (en local, sin dirección pública).
 * Los botones de acción (callback) se mantienen. Si no queda ninguno, se quita
 * el teclado.
 */
export function withoutLocalUrlButtons(payload: Record<string, unknown>): Record<string, unknown> {
    const markup = payload.reply_markup as { inline_keyboard?: InlineKeyboard } | undefined;
    if (!markup?.inline_keyboard) return payload;
    const rows = markup.inline_keyboard
        .map((row) => row.filter((b) => !('url' in b) || !isLocalUrl(b.url)))
        .filter((row) => row.length > 0);
    const rest = { ...payload };
    delete rest.reply_markup;
    return rows.length ? { ...rest, reply_markup: { inline_keyboard: rows } } : rest;
}

const CONNECT_ERROR_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);

/**
 * ¿Falló antes de conectar? Solo entonces se puede repetir el envío: si la
 * conexión se cortó después, Telegram pudo recibirlo y llegaría duplicado.
 */
export function failedBeforeConnecting(err: unknown): boolean {
    const cause = (err as { cause?: { code?: string; syscall?: string; errors?: unknown } } | null)?.cause;
    if (!cause) return false;
    // `errors`: ninguna de las direcciones del servidor respondió
    return Array.isArray(cause.errors) || cause.syscall === 'connect' || CONNECT_ERROR_CODES.has(cause.code ?? '');
}

/** Llama a un método de la API. Nunca lanza: devuelve ok:false si falla */
export async function telegramApi(method: string, payload: Record<string, unknown>): Promise<ApiResult> {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token) {
        console.log(`[telegram simulado] ${method} ${JSON.stringify(payload)}`);
        return { ok: true, result: { simulated: true } };
    }
    const send = () =>
        fetch(`https://api.telegram.org/bot${token}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(withoutLocalUrlButtons(payload)),
            signal: AbortSignal.timeout(10_000),
        });
    try {
        const res = await send().catch((err) => {
            if (!failedBeforeConnecting(err)) throw err;
            return send();
        });
        const data = (await res.json()) as ApiResult;
        if (!data.ok) console.error(`Telegram ${method} falló: ${data.description}`);
        return data;
    } catch (err) {
        console.error(`Telegram ${method} no responde:`, err);
        return { ok: false, description: String(err) };
    }
}

export function sendTelegramMessage(chatId: string, text: string, keyboard?: InlineKeyboard) {
    return telegramApi('sendMessage', {
        chat_id: chatId,
        text,
        link_preview_options: { is_disabled: true },
        ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
    });
}

/* ------------------------------------------------------------------ */
/* Avisos de la campana → Telegram                                     */
/* ------------------------------------------------------------------ */

/** Id del intercambio a partir del enlace del aviso (/exchanges/<id>) */
function exchangeIdFromLink(link: string | null): string | null {
    const m = link?.match(/^\/exchanges\/([0-9a-f-]{36})/);
    return m ? m[1] : null;
}

/** Botones del aviso: acciones rápidas si las hay; si no, «Abrir en ChronoShare» */
async function keyboardFor(type: NotificationType, link: string | null): Promise<InlineKeyboard | undefined> {
    const open: InlineKeyboard = link ? [[{ text: 'Abrir en ChronoShare', url: `${appBaseUrl()}${link}` }]] : [];
    const exchangeId = exchangeIdFromLink(link);

    if (type === NotificationType.EXCHANGE_REQUESTED && exchangeId) {
        return [
            [
                { text: 'Aceptar', callback_data: `ex_accept:${exchangeId}` },
                { text: 'Rechazar', callback_data: `ex_reject:${exchangeId}` },
            ],
            ...open,
        ];
    }

    if (type === NotificationType.SCHEDULE_PROPOSED && exchangeId) {
        const proposal = await prisma.message.findFirst({
            where: { exchangeId, type: MessageType.SCHEDULE_PROPOSAL, proposalStatus: ScheduleProposalStatus.PENDING },
            orderBy: { createdAt: 'desc' },
            select: { id: true, proposedSlots: true },
        });
        if (proposal) {
            const slots = proposal.proposedSlots
                .map((slot, i) => ({ slot, i }))
                .filter(({ slot }) => isSlotOpen(slot))
                .map(({ slot, i }) => [{ text: formatSlot(slot), callback_data: `slot_pick:${proposal.id}:${i}` }]);
            return [...slots, ...open];
        }
    }

    return open.length ? open : undefined;
}

/**
 * Envía por Telegram un aviso ya guardado. Se vuelve a leer de la base de
 * datos: si la transacción que lo creó se deshizo, no existe y no se envía.
 * No se envía si la persona no tiene Telegram vinculado, si ha desactivado los
 * avisos o si está en sus horas de silencio (el aviso sigue en la campana).
 */
export async function dispatchNotificationToTelegram(notificationId: string): Promise<'sent' | 'skipped'> {
    const notification = await prisma.notification.findUnique({
        where: { id: notificationId },
        select: {
            type: true,
            title: true,
            body: true,
            link: true,
            user: {
                select: {
                    telegramChatId: true,
                    telegramNotifyEvents: true,
                    telegramQuietStartHour: true,
                    telegramQuietEndHour: true,
                    isAnonymized: true,
                },
            },
        },
    });
    const user = notification?.user;
    if (!notification || !user?.telegramChatId || !user.telegramNotifyEvents || user.isAnonymized) return 'skipped';
    if (isWithinQuietHours(new Date(), user.telegramQuietStartHour, user.telegramQuietEndHour)) return 'skipped';

    const keyboard = await keyboardFor(notification.type, notification.link);
    const result = await sendTelegramMessage(user.telegramChatId, `${notification.title}\n\n${notification.body}`, keyboard);
    return result.ok ? 'sent' : 'skipped';
}

/**
 * Programa el envío para después de la respuesta (cuando la transacción ya
 * se ha confirmado). Fuera de una petición (script de polling) se usa un
 * pequeño retraso con la misma comprobación.
 */
export async function scheduleTelegramDispatch(notificationId: string): Promise<void> {
    const run = () => {
        dispatchNotificationToTelegram(notificationId).catch((err) =>
            console.error('Error enviando aviso por Telegram:', err)
        );
    };
    try {
        const { after } = await import('next/server');
        after(run);
    } catch {
        setTimeout(run, 1500);
    }
}
