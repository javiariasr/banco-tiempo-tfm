import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { handleTelegramUpdate, type TelegramUpdate } from '@/lib/telegram-updates';

/**
 * Webhook del bot de Telegram (Hito 7.5). Programado pero sin registrar (no hay
 * despliegue); en local se usa `npm run telegram:poll` con la misma lógica.
 *
 * Solo se aceptan peticiones con la cabecera X-Telegram-Bot-Api-Secret-Token
 * igual a TELEGRAM_WEBHOOK_SECRET (comparación en tiempo constante). Responde
 * siempre 200 a Telegram para que no reintente; los errores quedan en el log.
 */
function sameSecret(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (!secret) {
        return NextResponse.json({ error: 'TELEGRAM_WEBHOOK_SECRET no está configurado.' }, { status: 500 });
    }
    if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token') ?? '', secret)) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    let update: TelegramUpdate;
    try {
        update = (await request.json()) as TelegramUpdate;
    } catch {
        return NextResponse.json({ ok: true });
    }

    try {
        await handleTelegramUpdate(update);
    } catch (err) {
        console.error('Error procesando una actualización de Telegram:', err);
    }
    return NextResponse.json({ ok: true });
}
