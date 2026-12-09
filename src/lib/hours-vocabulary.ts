import type { ExchangeStatus, TransactionType } from '@prisma/client';
import { formatHours } from '@/lib/format';

/**
 * Vocabulario llano de las horas (Hito 5, G-03 y X-03).
 *
 * El mecanismo técnico se llama «Escrow» (custodia): al solicitar, las horas
 * pasan de «disponibles» a «reservadas»; al confirmar se pagan y, si se cancela,
 * se devuelven. En la interfaz solo se habla de «horas reservadas»; «Escrow» se
 * reserva a la documentación técnica.
 */

/** Signo menos tipográfico (U+2212), no el guion */
export const MINUS = '−';

export const TRANSACTION_LABELS: Record<
    TransactionType,
    { label: string; outgoing: boolean; fallback: string; badgeClass: string }
> = {
    WELCOME_BONUS: {
        label: 'Bono de bienvenida',
        outgoing: false,
        fallback: 'Horas de regalo al crear la cuenta',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    ESCROW_HOLD: {
        label: 'Reserva de horas',
        outgoing: true,
        fallback: 'Horas reservadas al solicitar un intercambio',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    ESCROW_RELEASE: {
        label: 'Horas devueltas',
        outgoing: false,
        fallback: 'Horas reservadas que vuelven a tu saldo',
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    EXPENSE: {
        label: 'Pago',
        outgoing: true,
        fallback: 'Pago de un servicio recibido',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    },
    INCOME: {
        label: 'Cobro',
        outgoing: false,
        fallback: 'Cobro por un servicio prestado',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    // Transferencias entre compañeros (Hito 7.6)
    PEER_TRANSFER_OUT: {
        label: 'Horas enviadas',
        outgoing: true,
        fallback: 'Horas transferidas a otra persona',
        badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
    },
    PEER_TRANSFER_IN: {
        label: 'Horas recibidas',
        outgoing: false,
        fallback: 'Horas transferidas por otra persona',
        badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
    },
    // Los asientos del fondo no tienen usuario: no aparecen en los historiales personales
    COMMUNITY_RESERVE: {
        label: 'Fondo Comunitario',
        outgoing: false,
        fallback: 'Excedente de un taller destinado al Fondo Comunitario',
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    },
};

/**
 * Descripción de un movimiento para mostrarla. Los movimientos antiguos se
 * guardaron con «Escrow» en el texto: se traducen solo al mostrarlos (los
 * registros de la base de datos no se modifican).
 */
export function displayTransactionDescription(description: string | null, type: TransactionType): string {
    if (!description) return TRANSACTION_LABELS[type].fallback;
    return description
        .replace(/^Retención Escrow por reserva en el taller: /, 'Reserva de plaza en el taller: ')
        .replace(/^Retención Escrow por /, 'Reserva por ')
        .replace(/^Devolución Escrow por /, 'Devolución por ');
}

/** Qué ha pasado con las horas de un intercambio, según su estado */
export function exchangeHoursLabel(status: ExchangeStatus, hours: number): string {
    const h = formatHours(hours);
    switch (status) {
        case 'PENDING':
        case 'ACCEPTED':
            return `${h} reservadas`;
        case 'COMPLETED':
            return `${h} pagadas`;
        case 'CANCELLED':
            return `${h} devueltas`;
        case 'DISPUTED':
            return `${h} congeladas en revisión`;
    }
}

/** Encabezado de una transferencia entre compañeros: «Enviadas a Ana» / «Recibidas de Ana» */
export function transferCounterpartPrefix(type: TransactionType): string | null {
    if (type === 'PEER_TRANSFER_OUT') return 'Enviadas a';
    if (type === 'PEER_TRANSFER_IN') return 'Recibidas de';
    return null;
}
