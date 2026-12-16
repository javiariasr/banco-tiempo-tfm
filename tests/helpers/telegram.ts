import { vi, type MockInstance } from 'vitest';
import { POST as telegramWebhook } from '@/app/api/telegram/webhook/route';
import type { TelegramUpdate } from '@/lib/telegram-updates';

/**
 * Las pruebas no tienen TELEGRAM_BOT_TOKEN, así que la aplicación funciona en
 * su modo simulado: en lugar de llamar a Telegram, escribe cada envío en la
 * consola («[telegram simulado] método {json}»). Aquí se recogen esas líneas.
 */
export type SentToTelegram = { method: string; payload: Record<string, unknown> };

const PREFIX = '[telegram simulado] ';

export function captureTelegram(): { sent: SentToTelegram[]; restore: () => void } {
    if (process.env.TELEGRAM_BOT_TOKEN) throw new Error('Pruebas detenidas: hay un token de Telegram real.');
    const sent: SentToTelegram[] = [];
    const spy: MockInstance = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
        const line = String(args[0] ?? '');
        if (!line.startsWith(PREFIX)) return;
        const rest = line.slice(PREFIX.length);
        const space = rest.indexOf(' ');
        sent.push({ method: rest.slice(0, space), payload: JSON.parse(rest.slice(space + 1)) });
    });
    return { sent, restore: () => spy.mockRestore() };
}

/** Llama al webhook como lo haría Telegram */
export function postToWebhook(body: unknown, secret: string | null = process.env.TELEGRAM_WEBHOOK_SECRET ?? null) {
    return telegramWebhook(
        new Request('http://localhost:3000/api/telegram/webhook', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(secret !== null ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {}),
            },
            body: typeof body === 'string' ? body : JSON.stringify(body),
        })
    );
}

let updateId = 1000;

/** Mensaje de texto en un chat privado (el id del chat es el de la persona) */
export function textUpdate(chatId: number, text: string, chatType = 'private'): TelegramUpdate {
    return {
        update_id: ++updateId,
        message: { message_id: updateId, text, chat: { id: chatId, type: chatType }, from: { id: chatId } },
    };
}

/** Pulsación de un botón de un mensaje del bot */
export function buttonUpdate(fromId: number, data: string): TelegramUpdate {
    return {
        update_id: ++updateId,
        callback_query: {
            id: `cb-${updateId}`,
            from: { id: fromId },
            data,
            message: { message_id: 77, text: 'Nueva solicitud de intercambio', chat: { id: fromId } },
        },
    };
}
