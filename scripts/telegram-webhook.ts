/**
 * Webhook del bot de Telegram en producción (Hito 12).
 *
 * Telegram entrega los mensajes del bot de una sola forma: o por webhook
 * (producción) o por consulta (npm run telegram:poll, en local). Mientras el
 * webhook esté registrado, la consulta local no recibe nada.
 *
 * Usa TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET de .env. El secreto tiene
 * que ser el mismo que el configurado en Vercel: Telegram lo envía en cada
 * petición y /api/telegram/webhook rechaza las que no lo traen.
 *
 * Uso:
 *   npm run telegram:webhook -- set https://banco-tiempo-tfm.vercel.app
 *   npm run telegram:webhook -- info
 *   npm run telegram:webhook -- delete     (para volver a npm run telegram:poll)
 */
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
const [command, baseUrl] = process.argv.slice(2);

type TelegramResult<T> = { ok: boolean; description?: string; result?: T };

async function call<T>(method: string, body?: Record<string, unknown>): Promise<TelegramResult<T>> {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
    });
    return (await res.json()) as TelegramResult<T>;
}

function fail(message: string): never {
    console.error(`❌ ${message}`);
    process.exit(1);
}

async function info() {
    const data = await call<{ url: string; pending_update_count: number; last_error_date?: number; last_error_message?: string }>(
        'getWebhookInfo'
    );
    if (!data.ok || !data.result) fail(`getWebhookInfo falló: ${data.description}`);
    const { url, pending_update_count, last_error_date, last_error_message } = data.result;
    console.log(url ? `Webhook: ${url}` : 'Sin webhook: el bot funciona por consulta (npm run telegram:poll).');
    console.log(`Mensajes pendientes de entregar: ${pending_update_count}`);
    if (last_error_date) {
        console.log(`Último error (${new Date(last_error_date * 1000).toLocaleString('es-ES')}): ${last_error_message}`);
    }
}

async function main() {
    if (!token) fail('Falta TELEGRAM_BOT_TOKEN en .env.');

    if (command === 'info') return info();

    if (command === 'delete') {
        const data = await call('deleteWebhook');
        if (!data.ok) fail(`deleteWebhook falló: ${data.description}`);
        console.log('✅ Webhook quitado. Ya puedes usar npm run telegram:poll.');
        return;
    }

    if (command === 'set') {
        if (!secret) fail('Falta TELEGRAM_WEBHOOK_SECRET en .env (el mismo que en Vercel).');
        // Telegram solo admite letras, números, «_» y «-», hasta 256 caracteres
        if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
            fail('TELEGRAM_WEBHOOK_SECRET solo puede tener letras, números, «_» y «-». Genera uno con: openssl rand -hex 32');
        }
        let url: URL;
        try {
            url = new URL('/api/telegram/webhook', baseUrl);
        } catch {
            fail('Indica la dirección de producción, por ejemplo: npm run telegram:webhook -- set https://banco-tiempo-tfm.vercel.app');
        }
        if (url.protocol !== 'https:') fail('Telegram exige HTTPS para el webhook.');

        const data = await call('setWebhook', {
            url: url.toString(),
            secret_token: secret,
            // Lo único que procesa el bot: mensajes y botones
            allowed_updates: ['message', 'callback_query'],
            drop_pending_updates: true,
        });
        if (!data.ok) fail(`setWebhook falló: ${data.description}`);
        console.log(`✅ Webhook registrado en ${url}.`);
        return info();
    }

    fail('Uso: npm run telegram:webhook -- set <dirección> | info | delete');
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));

// Módulo propio: las variables no chocan con las de los demás scripts
export {};
