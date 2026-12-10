'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { hashLinkToken } from '@/lib/telegram-updates';
import { sendTelegramMessage, telegramBotUsername } from '@/lib/telegram';
import { TELEGRAM_LINK_MINUTES, validateQuietHours } from '@/lib/telegram-shared';

async function currentUserId(): Promise<string | null> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { isAnonymized: true } });
    return dbUser && !dbUser.isAnonymized ? user.id : null;
}

/**
 * Enlace de vinculación (Hito 7.5): token aleatorio que caduca a los 30
 * minutos. Solo se guarda su hash; el token va en el enlace t.me.
 */
export async function generateTelegramLinkToken(): Promise<{ url: string; token: string } | { error: string }> {
    const userId = await currentUserId();
    if (!userId) return { error: 'Inicia sesión para conectar Telegram.' };
    const bot = telegramBotUsername();
    if (!bot) return { error: 'Telegram no está disponible en este servidor.' };

    const token = crypto.randomBytes(24).toString('hex');
    await prisma.user.update({
        where: { id: userId },
        data: {
            telegramLinkTokenHash: hashLinkToken(token),
            telegramLinkExpires: new Date(Date.now() + TELEGRAM_LINK_MINUTES * 60_000),
        },
    });
    // El token se devuelve aparte para el simulador de pruebas (npm run telegram:simulate)
    return { url: `https://t.me/${bot}?start=${token}`, token };
}

export type TelegramPrefsResult = { ok: true } | { ok: false; error: string };

/** Avisos, resumen semanal y horas de silencio (opcionales, como mucho 12 h) */
export async function updateTelegramPreferences(input: {
    notifyEvents: boolean;
    weeklyDigest: boolean;
    quietEnabled: boolean;
    quietStart: number;
    quietEnd: number;
}): Promise<TelegramPrefsResult> {
    const userId = await currentUserId();
    if (!userId) return { ok: false, error: 'Inicia sesión para cambiar tus preferencias.' };

    let quiet: { telegramQuietStartHour: number | null; telegramQuietEndHour: number | null } = {
        telegramQuietStartHour: null,
        telegramQuietEndHour: null,
    };
    if (input.quietEnabled) {
        const start = Number(input.quietStart);
        const end = Number(input.quietEnd);
        const check = validateQuietHours(start, end);
        if (!check.ok) return { ok: false, error: check.error };
        quiet = { telegramQuietStartHour: start, telegramQuietEndHour: end };
    }

    await prisma.user.update({
        where: { id: userId },
        data: {
            telegramNotifyEvents: Boolean(input.notifyEvents),
            telegramWeeklyDigest: Boolean(input.weeklyDigest),
            ...quiet,
        },
    });
    revalidatePath('/profile');
    return { ok: true };
}

export async function unlinkTelegram(): Promise<void> {
    const userId = await currentUserId();
    if (!userId) return;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { telegramChatId: true } });
    await prisma.user.update({
        where: { id: userId },
        data: { telegramChatId: null, telegramLinkTokenHash: null, telegramLinkExpires: null },
    });
    if (user?.telegramChatId) {
        await sendTelegramMessage(
            user.telegramChatId,
            'Has desconectado Telegram desde tu perfil de ChronoShare. No te enviaré más avisos.'
        );
    }
    revalidatePath('/profile');
}
