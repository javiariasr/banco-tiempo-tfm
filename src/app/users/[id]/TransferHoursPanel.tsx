'use client';

import { useActionState, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import { transferHoursToPeer } from './actions';
import SubmitButton from '@/components/SubmitButton';
import Alert from '@/components/Alert';
import { CharCount, FieldError, describedBy, fieldClass, useFocusFirstError } from '@/components/FormField';
import { formatHours } from '@/lib/format';
import {
    TRANSFER_AMOUNTS,
    TRANSFER_REASON_MAX,
    type TransferField,
    type TransferFormState,
} from '@/lib/peer-transfer-shared';

const FIELD_ORDER: readonly TransferField[] = ['amount', 'reason'];
const initialState: TransferFormState = { errors: {} };

/**
 * Transferir horas a otra persona desde su perfil (Hito 7.6).
 *
 * El formulario se despliega en la propia página (no es una ventana emergente)
 * para que en el móvil no tape nada ni dependa del teclado. Si quien mira
 * todavía no puede enviar horas, se explica por qué en lugar de esconder el botón.
 */
export default function TransferHoursPanel({
    recipientId,
    recipientName,
    canSend,
    blockedReason,
    availableHours,
    remainingToday,
}: {
    recipientId: string;
    recipientName: string;
    canSend: boolean;
    blockedReason?: string;
    availableHours: number;
    remainingToday: number;
}) {
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [state, formAction] = useActionState(transferHoursToPeer.bind(null, recipientId), initialState);
    const formRef = useRef<HTMLFormElement>(null);
    useFocusFirstError(formRef, state.errors, FIELD_ORDER);

    const done = Boolean(state.success);
    const prefix = 'transfer';

    return (
        <div className="space-y-3">
            {!open && (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-expanded={false}
                    aria-controls="transfer-panel"
                    className="tap inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                    <Gift className="size-4" aria-hidden="true" />
                    Transferir horas
                </button>
            )}

            {open && (
                <div id="transfer-panel" className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h2 className="text-base font-bold text-slate-900">Transferir horas a {recipientName}</h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                                Para agradecer un favor que no pasó por un anuncio. Las horas salen de tu saldo y no se pueden recuperar.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="tap shrink-0 text-sm font-medium text-slate-600 hover:text-slate-900"
                        >
                            Cerrar
                        </button>
                    </div>

                    {done ? (
                        <Alert variant="success">
                            {state.success} {recipientName} ya las tiene en su saldo y le hemos avisado.
                        </Alert>
                    ) : !canSend ? (
                        <Alert variant="info">{blockedReason}</Alert>
                    ) : (
                        <form ref={formRef} action={formAction} className="space-y-4" noValidate>
                            <p className="text-xs text-slate-600">
                                Tienes {formatHours(availableHours)} disponibles. Hoy puedes enviar hasta{' '}
                                <strong className="font-semibold text-slate-800">{formatHours(remainingToday)}</strong>{' '}
                                (máximo 3 h cada 24 horas).
                            </p>

                            <fieldset aria-describedby={state.errors.amount ? `${prefix}-amount-error` : undefined}>
                                <legend className="text-sm font-medium text-slate-800">Cantidad</legend>
                                <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-2">
                                    {TRANSFER_AMOUNTS.map((value, index) => {
                                        const disabled = value > remainingToday + 0.0001;
                                        return (
                                            <label
                                                key={value}
                                                className={`tap relative flex items-center justify-center rounded-lg border px-2 py-2 text-sm font-semibold transition has-[:checked]:border-indigo-600 has-[:checked]:bg-indigo-600 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500/40 ${
                                                    disabled
                                                        ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                                        : 'border-slate-300 bg-white text-slate-800 cursor-pointer hover:border-indigo-400'
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="amount"
                                                    value={value}
                                                    defaultChecked={index === 0}
                                                    disabled={disabled}
                                                    className="sr-only"
                                                />
                                                {formatHours(value)}
                                            </label>
                                        );
                                    })}
                                </div>
                                <FieldError id={`${prefix}-amount-error`} message={state.errors.amount} />
                            </fieldset>

                            <div>
                                <label htmlFor={`${prefix}-reason`} className="text-sm font-medium text-slate-800">
                                    Motivo
                                </label>
                                <input
                                    id={`${prefix}-reason`}
                                    name="reason"
                                    type="text"
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    maxLength={TRANSFER_REASON_MAX}
                                    placeholder="Ej.: Gracias por ayudarme con la mudanza"
                                    aria-invalid={Boolean(state.errors.reason)}
                                    aria-describedby={describedBy(prefix, 'reason', Boolean(state.errors.reason), `${prefix}-reason-hint`)}
                                    className={fieldClass(Boolean(state.errors.reason))}
                                />
                                <CharCount
                                    id={`${prefix}-reason-hint`}
                                    length={reason.trim().length}
                                    max={TRANSFER_REASON_MAX}
                                    hint={`Lo verá ${recipientName} en su historial.`}
                                />
                                <FieldError id={`${prefix}-reason-error`} message={state.errors.reason} />
                            </div>

                            {state.message && <Alert variant="error">{state.message}</Alert>}

                            <SubmitButton
                                pendingLabel="Transfiriendo…"
                                className="tap w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-indigo-600 transition"
                            >
                                Transferir horas
                            </SubmitButton>
                        </form>
                    )}
                </div>
            )}
        </div>
    );
}
