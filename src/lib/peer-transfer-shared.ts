import { formatHours } from '@/lib/format';
import type { FormState } from '@/lib/form-state';

/**
 * Transferencias de horas entre compañeros (Hito 7.6): constantes y validación
 * del formulario. Sin Prisma, para poder usarlo también en el navegador.
 */

export const TRANSFER_MIN = 0.5;
export const TRANSFER_MAX = 3;
export const TRANSFER_STEP = 0.5;
export const TRANSFER_DAILY_LIMIT = 3;
export const TRANSFER_REASON_MIN = 5;
export const TRANSFER_REASON_MAX = 140;
export const TRANSFER_AMOUNTS = [0.5, 1, 1.5, 2, 2.5, 3] as const;

export const EPSILON = 0.0001;

export type TransferField = 'amount' | 'reason';
export type TransferFormState = FormState<TransferField> & { success?: string };

/** Valida importe y motivo. Devuelve los datos o los errores por campo. */
export function parseTransferForm(formData: FormData):
    | { data: { amount: number; reason: string }; errors?: undefined }
    | { data?: undefined; errors: TransferFormState['errors'] } {
    const errors: TransferFormState['errors'] = {};

    const amount = Number(String(formData.get('amount') ?? '').replace(',', '.'));
    const validStep = Math.abs(amount / TRANSFER_STEP - Math.round(amount / TRANSFER_STEP)) < EPSILON;
    if (!Number.isFinite(amount) || amount < TRANSFER_MIN || amount > TRANSFER_MAX || !validStep) {
        errors.amount = `Elige una cantidad entre ${formatHours(TRANSFER_MIN)} y ${formatHours(TRANSFER_MAX)}.`;
    }

    const reason = String(formData.get('reason') ?? '').trim().replace(/\s+/g, ' ');
    if (reason.length < TRANSFER_REASON_MIN) {
        errors.reason = `Escribe el motivo (al menos ${TRANSFER_REASON_MIN} caracteres).`;
    } else if (reason.length > TRANSFER_REASON_MAX) {
        errors.reason = `El motivo puede tener como mucho ${TRANSFER_REASON_MAX} caracteres.`;
    }

    if (Object.keys(errors).length > 0) return { errors };
    return { data: { amount, reason } };
}
