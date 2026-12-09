'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { settleExchange } from '@/lib/exchange-settlement';
import {
    CHECKIN_MAX_ATTEMPTS,
    CHECKIN_TTL_MINUTES,
    generateCheckinCode,
    generateCheckinToken,
    hashSecret,
    isCheckinEligible,
    matchesHash,
    normalizeCheckinCode,
} from '@/lib/checkin';

/**
 * Cierre presencial con QR (Hito 6.5). Ver `src/lib/checkin.ts`.
 */

export type CheckinQrState =
    | { status: 'idle' }
    | { status: 'error'; message: string }
    | { status: 'ready'; qrSvg: string; code: string; url: string; expiresAt: string };

export type CheckinConfirmState = { error?: string };

const checkinSelect = {
    id: true,
    status: true,
    workshopId: true,
    requesterId: true,
    providerId: true,
    checkinTokenHash: true,
    checkinCodeHash: true,
    checkinExpiresAt: true,
    checkinAttempts: true,
    service: { select: { modality: true } },
    helpRequest: { select: { modality: true } },
} as const;

/** Dirección pública de la aplicación para el enlace del QR. */
async function getAppOrigin(): Promise<string> {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
    if (configured) return configured;
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
    const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
    return `${proto}://${host}`;
}

/**
 * Quien presta el servicio genera el QR y el código (válidos 15 minutos).
 * Generar uno nuevo invalida el anterior y reinicia los intentos.
 */
export async function generateCheckin(exchangeId: string): Promise<CheckinQrState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const exchange = await prisma.exchange.findUnique({ where: { id: exchangeId }, select: checkinSelect });
    if (!exchange || exchange.providerId !== user.id) {
        return { status: 'error', message: 'Solo quien presta el servicio puede mostrar el código de cierre.' };
    }
    if (!isCheckinEligible(exchange)) {
        return { status: 'error', message: 'El cierre con QR es para sesiones presenciales ya aceptadas.' };
    }

    const token = generateCheckinToken();
    const code = generateCheckinCode();
    const expiresAt = new Date(Date.now() + CHECKIN_TTL_MINUTES * 60_000);

    await prisma.exchange.update({
        where: { id: exchangeId },
        data: {
            checkinTokenHash: hashSecret(token),
            checkinCodeHash: hashSecret(code),
            checkinExpiresAt: expiresAt,
            checkinAttempts: 0,
        },
    });

    const url = `${await getAppOrigin()}/exchanges/${exchangeId}/checkin?token=${token}`;
    const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });

    return { status: 'ready', qrSvg, code, url, expiresAt: expiresAt.toISOString() };
}

/** Comprobaciones comunes antes de pagar. Devuelve un error legible o null. */
function checkConfirmable(
    exchange: { requesterId: string; checkinExpiresAt: Date | null; checkinTokenHash: string | null } & Parameters<
        typeof isCheckinEligible
    >[0],
    userId: string
): string | null {
    if (exchange.requesterId !== userId) {
        return 'Este código lo confirma la persona que recibe el servicio, desde su cuenta.';
    }
    if (!isCheckinEligible(exchange)) return 'Este intercambio ya no está pendiente de confirmar.';
    if (!exchange.checkinTokenHash || !exchange.checkinExpiresAt || exchange.checkinExpiresAt <= new Date()) {
        return 'El código ha caducado. Pide que generen uno nuevo.';
    }
    return null;
}

async function settleInPerson(exchangeId: string, userId: string) {
    await prisma.$transaction((tx) => settleExchange(tx, exchangeId, userId, { inPerson: true }));
    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}

/** Quien recibe el servicio teclea el código corto en su página del intercambio. */
export async function confirmCheckinByCode(
    exchangeId: string,
    _prev: CheckinConfirmState,
    formData: FormData
): Promise<CheckinConfirmState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const code = normalizeCheckinCode(String(formData.get('code') || ''));
    if (!code) return { error: 'Escribe el código que te muestran.' };

    const exchange = await prisma.exchange.findUnique({ where: { id: exchangeId }, select: checkinSelect });
    if (!exchange) return { error: 'No se ha encontrado el intercambio.' };

    const problem = checkConfirmable(exchange, user.id);
    if (problem) return { error: problem };

    if (exchange.checkinAttempts >= CHECKIN_MAX_ATTEMPTS) {
        return { error: 'Demasiados intentos fallidos. Pide que generen un código nuevo.' };
    }

    if (!matchesHash(code, exchange.checkinCodeHash)) {
        const updated = await prisma.exchange.update({
            where: { id: exchangeId },
            data: { checkinAttempts: { increment: 1 } },
            select: { checkinAttempts: true },
        });
        const left = Math.max(0, CHECKIN_MAX_ATTEMPTS - updated.checkinAttempts);
        return {
            error:
                left > 0
                    ? `Código incorrecto. Te ${left === 1 ? 'queda 1 intento' : `quedan ${left} intentos`}.`
                    : 'Código incorrecto. Ya no quedan intentos: pide que generen un código nuevo.',
        };
    }

    await settleInPerson(exchangeId, user.id);
    redirect(`/exchanges/${exchangeId}?checkin=ok`);
}

/** Confirmación desde el enlace del QR (página /exchanges/[id]/checkin). */
export async function confirmCheckinByToken(exchangeId: string, token: string): Promise<void> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const exchange = await prisma.exchange.findUnique({ where: { id: exchangeId }, select: checkinSelect });
    const problem = !exchange
        ? 'No se ha encontrado el intercambio.'
        : checkConfirmable(exchange, user.id) ??
          (matchesHash(token, exchange.checkinTokenHash) ? null : 'Este QR no es válido o ya se ha usado.');

    if (problem) {
        redirect(`/exchanges/${exchangeId}/checkin?error=${encodeURIComponent(problem)}`);
    }

    await settleInPerson(exchangeId, user.id);
    redirect(`/exchanges/${exchangeId}?checkin=ok`);
}
