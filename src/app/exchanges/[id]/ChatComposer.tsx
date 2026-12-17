'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import { CalendarPlus, Plus, Send, X } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import SubmitButton from '@/components/SubmitButton';
import Alert from '@/components/Alert';
import { PROPOSAL_MAX_SLOTS, PROPOSAL_MIN_LEAD_MINUTES } from '@/lib/schedule-proposal-shared';
import { proposeSchedule } from './actions';
import { TEXT_LIMITS } from '@/lib/text-limits';

/** Fecha en el formato de <input type="datetime-local">, en la zona del navegador */
function toLocalValue(date: Date): string {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

/**
 * Caja de mensaje del chat con «Proponer horario» (Hito 7.2). El panel de
 * propuesta se despliega encima del campo de mensaje con 1 a 3 huecos.
 */
export default function ChatComposer({
    exchangeId,
    otherUserName,
    sendAction,
    canPropose,
}: {
    exchangeId: string;
    otherUserName: string;
    sendAction: (formData: FormData) => Promise<void>;
    canPropose: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [slots, setSlots] = useState<string[]>(['']);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [isPending, startTransition] = useTransition();
    // Fecha mínima del selector: se calcula al abrir el panel (en el navegador)
    const [minValue, setMinValue] = useState<string | undefined>(undefined);
    const baseId = useId();

    // El aviso de «Propuesta enviada» se quita solo: la tarjeta del chat ya lo refleja
    useEffect(() => {
        if (!sent) return;
        const timer = setTimeout(() => setSent(false), 6000);
        return () => clearTimeout(timer);
    }, [sent]);

    const close = () => {
        setOpen(false);
        setSlots(['']);
        setError(null);
    };

    const submitProposal = (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const filled = slots.filter(Boolean);
        if (filled.length === 0) {
            setError('Elige al menos una fecha y hora.');
            return;
        }
        // El selector da la hora local del navegador: se envía como instante exacto
        const iso = filled.map((v) => new Date(v).toISOString());
        startTransition(async () => {
            const result = await proposeSchedule(exchangeId, iso);
            if (result.ok) {
                close();
                setSent(true);
            } else {
                setError(result.error);
            }
        });
    };

    return (
        <div className="space-y-3">
            {sent && !open && (
                <Alert variant="success">
                    Propuesta enviada. Avisaremos a {otherUserName} para que elija un hueco.
                </Alert>
            )}

            {open && (
                <form
                    onSubmit={submitProposal}
                    aria-labelledby={`${baseId}-title`}
                    className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/60 p-4"
                >
                    <div>
                        <h3 id={`${baseId}-title`} className="text-sm font-bold text-slate-900">
                            Proponer horario
                        </h3>
                        <p className="text-xs text-slate-600">
                            Hasta {PROPOSAL_MAX_SLOTS} huecos. {otherUserName} elegirá uno con un clic.
                        </p>
                    </div>

                    {error && <Alert variant="error">{error}</Alert>}

                    <ol className="space-y-2">
                        {slots.map((value, i) => (
                            <li key={i} className="flex items-end gap-2">
                                <div className="flex-1 min-w-0">
                                    <label htmlFor={`${baseId}-slot-${i}`} className="block text-xs font-medium text-slate-700 mb-1">
                                        Hueco {i + 1}
                                    </label>
                                    <input
                                        id={`${baseId}-slot-${i}`}
                                        type="datetime-local"
                                        required={i === 0}
                                        min={minValue}
                                        value={value}
                                        onChange={(e) => setSlots((s) => s.map((v, j) => (j === i ? e.target.value : v)))}
                                        className="w-full min-h-11 appearance-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                                    />
                                </div>
                                {slots.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => setSlots((s) => s.filter((_, j) => j !== i))}
                                        aria-label={`Quitar el hueco ${i + 1}`}
                                        className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                                    >
                                        <X aria-hidden="true" className="size-4" />
                                    </button>
                                )}
                            </li>
                        ))}
                    </ol>

                    {slots.length < PROPOSAL_MAX_SLOTS && (
                        <button
                            type="button"
                            onClick={() => setSlots((s) => [...s, ''])}
                            className="tap inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline cursor-pointer"
                        >
                            <Plus aria-hidden="true" className="size-4" />
                            Añadir otro hueco
                        </button>
                    )}

                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            onClick={close}
                            className={buttonClass('secondary')}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={isPending}
                            className={buttonClass('primary', 'md', 'disabled:opacity-60')}
                        >
                            {isPending ? 'Enviando…' : 'Enviar propuesta'}
                        </button>
                    </div>
                </form>
            )}

            <form action={sendAction} className="flex gap-2">
                {canPropose && (
                    <button
                        type="button"
                        onClick={() => {
                            setSent(false);
                            setMinValue(toLocalValue(new Date(Date.now() + PROPOSAL_MIN_LEAD_MINUTES * 60000)));
                            setOpen((o) => !o);
                        }}
                        aria-expanded={open}
                        aria-label="Proponer horario"
                        title="Proponer horario"
                        className={`tap shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                            open
                                ? 'border-brand-300 bg-brand-50 text-brand-700'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-brand-50 hover:text-brand-700'
                        }`}
                    >
                        <CalendarPlus aria-hidden="true" className="size-4" />
                        <span className="hidden sm:inline">Proponer horario</span>
                    </button>
                )}
                <label htmlFor="chat-message" className="sr-only">
                    Mensaje para {otherUserName}
                </label>
                <input
                    id="chat-message"
                    name="content"
                    type="text"
                    required
                    maxLength={TEXT_LIMITS.chatMessage}
                    placeholder="Escribe un mensaje…"
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <SubmitButton
                    pendingLabel="Enviando…"
                    className={buttonClass('primary', 'md', 'shrink-0 max-sm:!px-3')}
                >
                    <Send aria-hidden="true" className="size-4 shrink-0" />
                    <span className="max-sm:sr-only">Enviar</span>
                </SubmitButton>
            </form>
        </div>
    );
}
