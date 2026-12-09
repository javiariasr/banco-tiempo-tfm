import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { ExchangeStatus, ServiceModality } from '@prisma/client';

/**
 * Cierre presencial con QR (Hito 6.5).
 *
 * Al terminar una sesión en persona, quien ha prestado el servicio muestra en
 * su móvil un QR (enlace con un token largo) y un código corto de respaldo.
 * Quien lo recibió lo escanea o teclea el código y confirma: se pagan las
 * horas reservadas, como con «Confirmar entrega y pagar», y además queda
 * constancia de que se confirmó en persona (`inPersonVerifiedAt`).
 *
 * Seguridad:
 * - En la base de datos solo se guardan hashes SHA-256 (si se filtrara la
 *   tabla, no servirían para confirmar nada).
 * - Caducan a los 15 minutos y el código corto admite 5 intentos fallidos.
 * - La comparación es de tiempo constante (`timingSafeEqual`).
 * - Solo puede confirmar el solicitante (quien paga): el QR no da permisos a
 *   quien lo escanee, solo prueba que ambas personas estaban juntas.
 */
import { CHECKIN_CODE_LENGTH } from '@/lib/checkin-shared';

export { CHECKIN_CODE_LENGTH, CHECKIN_MAX_ATTEMPTS, CHECKIN_TTL_MINUTES } from '@/lib/checkin-shared';
// Sin caracteres que se confunden al teclear (0/O, 1/I/L)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function hashSecret(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

export function generateCheckinToken(): string {
    return randomBytes(20).toString('hex');
}

export function generateCheckinCode(): string {
    let code = '';
    for (let i = 0; i < CHECKIN_CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return code;
}

/** Normaliza lo que teclea la persona: mayúsculas y sin espacios ni guiones. */
export function normalizeCheckinCode(input: string): string {
    return input.toUpperCase().replace(/[\s-]/g, '');
}

/** ¿Coincide el valor con el hash guardado? (tiempo constante) */
export function matchesHash(value: string, storedHash: string | null): boolean {
    if (!storedHash) return false;
    const a = Buffer.from(hashSecret(value), 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
}

interface CheckinExchange {
    status: ExchangeStatus;
    workshopId: string | null;
    service?: { modality: ServiceModality } | null;
    helpRequest?: { modality: ServiceModality } | null;
}

/**
 * El cierre con QR es para sesiones presenciales de un servicio o de una
 * petición «Busco ayuda» ya aceptadas. Los talleres tienen su propia regla
 * (se confirma la asistencia cuando el taller ha empezado).
 */
export function isCheckinEligible(exchange: CheckinExchange): boolean {
    if (exchange.status !== ExchangeStatus.ACCEPTED || exchange.workshopId) return false;
    const modality = exchange.service?.modality ?? exchange.helpRequest?.modality;
    return modality === ServiceModality.IN_PERSON;
}

export function isCheckinActive(exchange: { checkinExpiresAt: Date | null; checkinTokenHash: string | null }): boolean {
    return Boolean(exchange.checkinTokenHash && exchange.checkinExpiresAt && exchange.checkinExpiresAt > new Date());
}
