import crypto from 'node:crypto';
import { MessageType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ExchangeActionError, acceptExchangeAs, cancelExchangeAs } from '@/lib/exchange-actions';
import { ProposalError, acceptScheduleSlot } from '@/lib/schedule-proposals';
import { formatSlot } from '@/lib/schedule-proposal-shared';
import { appBaseUrl, sendTelegramMessage, telegramApi } from '@/lib/telegram';

/**
 * Procesa lo que llega de Telegram (Hito 7.5), venga del webhook o del
 * polling local: vincular con /start <token>, desvincular con /stop y los
 * botones de las acciones rápidas.
 */

export type TelegramUpdate = {
    update_id?: number;
    message?: {
        message_id: number;
        text?: string;
        chat: { id: number; type: string };
        from?: { id: number };
    };
    callback_query?: {
        id: string;
        from: { id: number };
        data?: string;
        message?: { message_id: number; text?: string; chat: { id: number } };
    };
};

export function hashLinkToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
    if (update.callback_query) return handleCallback(update.callback_query);
    if (update.message) return handleMessage(update.message);
}

/* ------------------------------------------------------------------ */
/* Mensajes: /start <token>, /start, /stop                             */
/* ------------------------------------------------------------------ */

const HELP_TEXT =
    'Soy el bot de avisos de ChronoShare. Para conectar tu cuenta, entra en tu perfil de ChronoShare y pulsa «Conectar con Telegram». No necesito tu número de teléfono.\n\nPara dejar de recibir avisos, escribe /stop.';

async function handleMessage(message: NonNullable<TelegramUpdate['message']>) {
    // Solo chats privados: el id del chat es el de la persona
    if (message.chat.type !== 'private') return;
    const chatId = String(message.chat.id);
    const text = message.text?.trim() ?? '';

    if (text.startsWith('/start')) {
        const token = text.slice('/start'.length).trim();
        if (!token) {
            await sendTelegramMessage(chatId, HELP_TEXT);
            return;
        }
        await linkAccount(chatId, token);
        return;
    }

    if (text === '/stop') {
        const { count } = await prisma.user.updateMany({
            where: { telegramChatId: chatId },
            data: { telegramChatId: null },
        });
        await sendTelegramMessage(
            chatId,
            count > 0
                ? 'Listo: he desvinculado tu cuenta y no te enviaré más avisos. Puedes volver a conectarla desde tu perfil cuando quieras.'
                : 'Este chat no estaba vinculado a ninguna cuenta.'
        );
        return;
    }

    await sendTelegramMessage(chatId, HELP_TEXT);
}

async function linkAccount(chatId: string, token: string) {
    const user = await prisma.user.findUnique({
        where: { telegramLinkTokenHash: hashLinkToken(token) },
        select: { id: true, name: true, telegramLinkExpires: true, isAnonymized: true },
    });
    if (!user || user.isAnonymized || !user.telegramLinkExpires || user.telegramLinkExpires < new Date()) {
        await sendTelegramMessage(
            chatId,
            'El enlace no es válido o ha caducado (dura 30 minutos). Genera uno nuevo desde tu perfil de ChronoShare.'
        );
        return;
    }

    await prisma.$transaction(async (tx) => {
        // Un chat solo puede estar vinculado a una cuenta: se quita de la anterior
        await tx.user.updateMany({
            where: { telegramChatId: chatId, id: { not: user.id } },
            data: { telegramChatId: null },
        });
        await tx.user.update({
            where: { id: user.id },
            data: { telegramChatId: chatId, telegramLinkTokenHash: null, telegramLinkExpires: null },
        });
    });

    await sendTelegramMessage(
        chatId,
        `Cuenta conectada, ${user.name}. A partir de ahora te avisaré aquí y podrás aceptar solicitudes o elegir horarios con un botón.\n\nPuedes cambiar las preferencias y las horas de silencio en tu perfil, o escribir /stop para desconectar.`,
        [[{ text: 'Abrir mi perfil', url: `${appBaseUrl()}/profile` }]]
    );
}

/* ------------------------------------------------------------------ */
/* Botones                                                             */
/* ------------------------------------------------------------------ */

type CallbackQuery = NonNullable<TelegramUpdate['callback_query']>;

async function handleCallback(query: CallbackQuery) {
    const answer = (text: string) => telegramApi('answerCallbackQuery', { callback_query_id: query.id, text });

    // Quién pulsa se identifica solo por su id de Telegram
    const user = await prisma.user.findUnique({
        where: { telegramChatId: String(query.from.id) },
        select: { id: true, isAnonymized: true },
    });
    if (!user || user.isAnonymized) {
        await answer('Este Telegram no está vinculado a ninguna cuenta de ChronoShare.');
        return;
    }

    const [action, id, index] = (query.data ?? '').split(':');
    let done: string;
    let exchangeId: string | null = null;

    try {
        if (action === 'ex_accept' && id) {
            await acceptExchangeAs(user.id, id);
            exchangeId = id;
            done = 'Solicitud aceptada desde Telegram.';
        } else if (action === 'ex_reject' && id) {
            await cancelExchangeAs(user.id, id, { rejectPendingOnly: true });
            exchangeId = id;
            done = 'Solicitud rechazada desde Telegram. Se han devuelto las horas a quien la pidió.';
        } else if (action === 'slot_pick' && id) {
            const proposal = await prisma.message.findUnique({
                where: { id },
                select: { type: true, proposedSlots: true },
            });
            const slot = proposal?.type === MessageType.SCHEDULE_PROPOSAL ? proposal.proposedSlots[Number(index)] : undefined;
            if (!slot) throw new ProposalError('Ese hueco ya no existe.');
            exchangeId = await acceptScheduleSlot({ messageId: id, userId: user.id, slotIso: slot.toISOString() });
            done = `Horario aceptado desde Telegram: ${formatSlot(slot)}.`;
        } else {
            await answer('Acción desconocida.');
            return;
        }
    } catch (err) {
        if (err instanceof ExchangeActionError || err instanceof ProposalError) {
            // Ya no se puede (pulsación repetida, otra persona se adelantó…): se quitan los botones
            await answer(err.message);
            await editResult(query, `No se ha podido: ${err.message}`, null);
            return;
        }
        console.error('Error en una acción de Telegram:', err);
        await answer('Algo ha fallado. Inténtalo desde la web.');
        return;
    }

    await answer(done);
    await editResult(query, done, exchangeId);
}

/** Edita el mensaje original: quita los botones de acción y añade el resultado */
async function editResult(query: CallbackQuery, result: string, exchangeId: string | null) {
    if (!query.message) return;
    await telegramApi('editMessageText', {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        text: `${query.message.text ?? ''}\n\n${result}`.trim(),
        link_preview_options: { is_disabled: true },
        ...(exchangeId
            ? { reply_markup: { inline_keyboard: [[{ text: 'Abrir en ChronoShare', url: `${appBaseUrl()}/exchanges/${exchangeId}` }]] } }
            : {}),
    });
}
