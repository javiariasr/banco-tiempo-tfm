/**
 * Bot de Telegram en local, sin webhook (Hito 7.5).
 *
 * Pide a Telegram los mensajes nuevos (getUpdates, con espera larga) y los
 * procesa con la misma lógica que el webhook (src/lib/telegram-updates.ts):
 * vincular con /start <token>, /stop y los botones de acciones rápidas.
 * Necesita TELEGRAM_BOT_TOKEN en .env. Ctrl+C para parar.
 *
 * Uso:  npm run telegram:poll
 */
import { handleTelegramUpdate, type TelegramUpdate } from '../src/lib/telegram-updates';
import { prisma } from '../src/lib/prisma';

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
    console.error('❌ Falta TELEGRAM_BOT_TOKEN en .env. Sin bot, usa npm run telegram:simulate.');
    process.exit(1);
}

let offset = 0;
let running = true;
process.on('SIGINT', () => {
    running = false;
    console.log('\nParando…');
});

async function main() {
    const me = (await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json()) as {
        ok: boolean;
        result?: { username: string };
        description?: string;
    };
    if (!me.ok) throw new Error(`El token no es válido: ${me.description}`);
    console.log(`Escuchando a @${me.result?.username}… (Ctrl+C para parar)`);

    while (running) {
        try {
            const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }),
            });
            const data = (await res.json()) as { ok: boolean; result?: (TelegramUpdate & { update_id: number })[]; description?: string };
            if (!data.ok) {
                console.error(`getUpdates falló: ${data.description}`);
                await new Promise((r) => setTimeout(r, 5000));
                continue;
            }
            for (const update of data.result ?? []) {
                offset = update.update_id + 1;
                const what = update.callback_query ? `botón ${update.callback_query.data}` : `mensaje «${update.message?.text ?? ''}»`;
                console.log(`← ${what}`);
                await handleTelegramUpdate(update).catch((err) => console.error('Error procesando:', err));
            }
        } catch (err) {
            console.error('Sin conexión con Telegram, reintento en 5 s:', err instanceof Error ? err.message : err);
            await new Promise((r) => setTimeout(r, 5000));
        }
    }
}

main()
    .catch((err) => {
        console.error('❌', err instanceof Error ? err.message : err);
        process.exitCode = 1;
    })
    // Margen para los avisos programados con retraso antes de cerrar
    .finally(() => setTimeout(() => prisma.$disconnect(), 2000));
