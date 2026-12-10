import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSmartMatches } from '@/lib/matching';
import { appBaseUrl, sendTelegramMessage } from '@/lib/telegram';
import { isWithinQuietHours } from '@/lib/telegram-shared';
import { formatHours } from '@/lib/format';

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
    const a = Buffer.from(request.headers.get('authorization') || '');
    const b = Buffer.from(`Bearer ${secret}`);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Resumen semanal por Telegram (Hito 7.5), pensado para los lunes por la
 * mañana (sin programar: no hay despliegue). Para cada persona con Telegram
 * vinculado y el resumen activado: hasta 3 recomendaciones y su cadena de
 * intercambio, del motor del Hito 7.4. No se envía si no hay nada que
 * contar o si está en sus horas de silencio.
 *
 * GET o POST con `Authorization: Bearer <CRON_SECRET>`.
 */
async function handleDigest(request: Request) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret) {
        return NextResponse.json({ error: 'CRON_SECRET no está configurado en el servidor.' }, { status: 500 });
    }
    if (!isAuthorizedCronRequest(request, cronSecret)) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const users = await prisma.user.findMany({
        where: { telegramChatId: { not: null }, telegramWeeklyDigest: true, isAnonymized: false },
        select: { id: true, name: true, telegramChatId: true, telegramQuietStartHour: true, telegramQuietEndHour: true },
    });

    const now = new Date();
    let sent = 0;
    let skippedQuiet = 0;
    let skippedEmpty = 0;
    let failed = 0;
    const base = appBaseUrl();

    for (const user of users) {
        if (isWithinQuietHours(now, user.telegramQuietStartHour, user.telegramQuietEndHour)) {
            skippedQuiet++;
            continue;
        }
        const { recommendations, chain, names } = await getSmartMatches(user.id);
        const top = recommendations.slice(0, 3);
        if (top.length === 0 && !chain) {
            skippedEmpty++;
            continue;
        }

        const lines = [`Hola, ${user.name.split(' ')[0]}. Esta semana en ChronoShare:`];
        if (top.length) {
            lines.push('');
            for (const rec of top) {
                const owner = names[rec.kind === 'service' ? rec.item.providerId : rec.item.requesterId] ?? '';
                lines.push(
                    rec.kind === 'service'
                        ? `• ${rec.item.title} (${formatHours(rec.item.hoursCost)}, ${owner})`
                        : `• ${owner} pide ayuda: ${rec.item.title} (ofrece ${formatHours(rec.item.hoursOffered)})`
                );
            }
        }
        if (chain) {
            const others = chain.steps.map((s) => s.helpedId).filter((id) => id !== user.id).map((id) => names[id]);
            lines.push('', `Además, hay una cadena de intercambio entre tú, ${others.join(' y ')}: os podéis ayudar en círculo.`);
        }

        const result = await sendTelegramMessage(user.telegramChatId!, lines.join('\n'), [
            [{ text: 'Ver en ChronoShare', url: `${base}/` }],
        ]);
        if (result.ok) sent++;
        else failed++;
    }

    return NextResponse.json({ linked: users.length, sent, skippedQuiet, skippedEmpty, failed });
}

export async function GET(request: Request) {
    return handleDigest(request);
}

export async function POST(request: Request) {
    return handleDigest(request);
}
