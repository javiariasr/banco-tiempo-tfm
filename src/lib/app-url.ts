import { headers } from 'next/headers';

/**
 * Dirección pública de la aplicación para enlaces que salen de ella (QR de
 * cierre presencial, QR del certificado). En producción se fija con
 * NEXT_PUBLIC_APP_URL; si falta, se deduce de la petición.
 */
export async function getAppOrigin(): Promise<string> {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
    if (configured) return configured;
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
    const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
    return `${proto}://${host}`;
}
