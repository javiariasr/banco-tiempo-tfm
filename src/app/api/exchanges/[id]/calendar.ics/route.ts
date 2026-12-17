import { NextResponse } from 'next/server';
import { ExchangeStatus } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { buildExchangeIcs } from '@/lib/calendar';
import { exchangeOriginSelect, getExchangeModality, getExchangeTitle } from '@/lib/exchange-display';

/**
 * Descarga un archivo .ics (RFC 5545) para un intercambio aceptado con fecha programada.
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const exchange = await prisma.exchange.findUnique({
        where: { id },
        include: {
            ...exchangeOriginSelect,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
        },
    });

    if (!exchange) {
        return NextResponse.json(
            { error: 'Intercambio no encontrado' },
            { status: 404 }
        );
    }

    if (exchange.requesterId !== user.id && exchange.providerId !== user.id) {
        return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
    }

    if (exchange.status !== ExchangeStatus.ACCEPTED || !exchange.scheduledAt) {
        return NextResponse.json(
            { error: 'El intercambio debe estar aceptado y tener fecha programada.' },
            { status: 400 }
        );
    }

    const isRequester = exchange.requesterId === user.id;
    const otherUserName = isRequester
        ? exchange.provider.name
        : exchange.requester.name;

    const origin = new URL(request.url).origin;
    const icsContent = buildExchangeIcs({
        exchangeId: exchange.id,
        serviceTitle: getExchangeTitle(exchange),
        modality: getExchangeModality(exchange),
        hoursAmount: exchange.hoursAmount,
        scheduledAt: exchange.scheduledAt,
        otherUserName,
        roomUrl: `${origin}/exchanges/${exchange.id}`,
    });

    return new NextResponse(icsContent, {
        status: 200,
        headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `attachment; filename="chronoshare-${exchange.id.slice(0, 8)}.ics"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
