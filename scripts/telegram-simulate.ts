/**
 * Simulador de Telegram para pruebas sin bot (Hito 7.5).
 *
 * Envía al webhook local lo mismo que enviaría Telegram, con la cabecera
 * secreta. Con el servidor en modo simulado (sin TELEGRAM_BOT_TOKEN), las
 * respuestas del bot aparecen en la consola del servidor.
 *
 * Uso:
 *   npm run telegram:simulate -- start <token>          vincular (el token sale en el perfil)
 *   npm run telegram:simulate -- press <callback_data>  pulsar un botón (sale en la consola del servidor)
 *   npm run telegram:simulate -- stop                   desvincular
 *   npm run telegram:simulate -- text "hola"            cualquier otro mensaje
 *
 * Opciones (variables de entorno): SIM_URL (por defecto http://localhost:3000),
 * SIM_CHAT_ID (id ficticio del chat, por defecto 990000001).
 */
const [command, arg] = process.argv.slice(2);
const url = `${(process.env.SIM_URL ?? 'http://localhost:3000').replace(/\/+$/, '')}/api/telegram/webhook`;
const chatId = Number(process.env.SIM_CHAT_ID ?? 990000001);
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

if (!secret) {
    console.error('❌ Falta TELEGRAM_WEBHOOK_SECRET (el mismo que use el servidor).');
    process.exit(1);
}

const id = Date.now();
const message = (text: string) => ({
    update_id: id,
    message: { message_id: id, text, chat: { id: chatId, type: 'private' }, from: { id: chatId } },
});

let update: unknown;
switch (command) {
    case 'start':
        update = message(arg ? `/start ${arg}` : '/start');
        break;
    case 'stop':
        update = message('/stop');
        break;
    case 'text':
        update = message(arg ?? '');
        break;
    case 'press':
        if (!arg) {
            console.error('❌ Indica el callback_data, p. ej. ex_accept:<id>');
            process.exit(1);
        }
        update = {
            update_id: id,
            callback_query: {
                id: String(id),
                from: { id: chatId },
                data: arg,
                message: { message_id: id, text: '(mensaje simulado)', chat: { id: chatId } },
            },
        };
        break;
    default:
        console.error('Uso: npm run telegram:simulate -- start <token> | press <callback_data> | stop | text "…"');
        process.exit(1);
}

fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify(update),
})
    .then(async (res) => console.log(`→ ${command} ${arg ?? ''} · chat ${chatId} · HTTP ${res.status} ${await res.text()}`))
    .catch((err) => {
        console.error('❌ No se pudo contactar con el servidor:', err instanceof Error ? err.message : err);
        process.exitCode = 1;
    });
