import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ExchangeStatus, NotificationType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { PENDING_REMINDER_MS } from '@/lib/exchange-reminders';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { formatHours } from '@/lib/format';

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
    const authHeader = request.headers.get('authorization') || '';
    const expected = `Bearer ${secret}`;
    const a = Buffer.from(authHeader);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Envía un recordatorio único in-app para solicitudes PENDING > 72h.
 *
 * Decisión de diseño (Hito 3): pasadas 72 h la solicitud NO caduca ni se cancela
 * automáticamente; las horas siguen retenidas en Escrow y solo se avisa a ambas
 * partes para que acepten, rechacen o cancelen manualmente.
 *
 * Acepta GET (Vercel Cron) y POST (curl / planificadores externos); ambos exigen
 * la cabecera `Authorization: Bearer <CRON_SECRET>`.
 */
async function handleReminderRequest(request: Request) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret) {
        return NextResponse.json(
            { error: 'CRON_SECRET no está configurado en el servidor.' },
            { status: 500 }
        );
    }

    if (!isAuthorizedCronRequest(request, cronSecret)) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const now = new Date();
    const cutoffDate = new Date(now.getTime() - PENDING_REMINDER_MS);

    const staleExchanges = await prisma.exchange.findMany({
        where: {
            status: ExchangeStatus.PENDING,
            staleRemindedAt: null,
            createdAt: { lte: cutoffDate },
        },
        include: {
            ...exchangeOriginSelect,
        },
    });

    let remindedCount = 0;

    for (const exchange of staleExchanges) {
        const sent = await prisma.$transaction(async (tx) => {
            const claimed = await tx.exchange.updateMany({
                where: {
                    id: exchange.id,
                    status: ExchangeStatus.PENDING,
                    staleRemindedAt: null,
                },
                data: { staleRemindedAt: now },
            });

            if (claimed.count === 0) return false;

            await createNotification(
                {
                    userId: exchange.requesterId,
                    type: NotificationType.EXCHANGE_PENDING_REMINDER,
                    title: 'Solicitud pendiente desde hace más de 72 h',
                    body: `«${getExchangeTitle(exchange)}» sigue pendiente de respuesta. Tus horas reservadas (${formatHours(exchange.hoursAmount)}) siguen a salvo; puedes esperar o cancelar para recuperarlas.`,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            await createNotification(
                {
                    userId: exchange.providerId,
                    type: NotificationType.EXCHANGE_PENDING_REMINDER,
                    title: 'Tienes una solicitud pendiente desde hace > 72 h',
                    body: `La solicitud para «${getExchangeTitle(exchange)}» (${formatHours(exchange.hoursAmount)}) lleva más de 72 h esperando respuesta. Acéptala o recházala manualmente.`,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            return true;
        });

        if (sent) remindedCount += 1;
    }

    return NextResponse.json({
        ok: true,
        remindedCount,
        checkedAt: now.toISOString(),
    });
}

export async function GET(request: Request) {
    return handleReminderRequest(request);
}

export async function POST(request: Request) {
    return handleReminderRequest(request);
}
