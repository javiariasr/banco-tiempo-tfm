import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ExchangeStatus, NotificationType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { PENDING_REMINDER_MS } from '@/lib/exchange-reminders';

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
    const authHeader = request.headers.get('authorization') || '';
    const expected = `Bearer ${secret}`;
    const a = Buffer.from(authHeader);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Envía un recordatorio único in-app (sin cancelar el Escrow) para solicitudes PENDING > 72h.
 */
export async function POST(request: Request) {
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
            service: { select: { title: true } },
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
                    body: `«${exchange.service.title}» sigue pendiente de respuesta. Tus ${exchange.hoursAmount.toFixed(1)} h siguen seguras en Escrow; puedes esperar o cancelar manualmente.`,
                    link: `/exchanges/${exchange.id}`,
                },
                tx
            );

            await createNotification(
                {
                    userId: exchange.providerId,
                    type: NotificationType.EXCHANGE_PENDING_REMINDER,
                    title: 'Tienes una solicitud pendiente desde hace > 72 h',
                    body: `La solicitud para «${exchange.service.title}» (${exchange.hoursAmount.toFixed(1)} h) lleva más de 72 h esperando respuesta. Acéptala o recházala manualmente.`,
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
