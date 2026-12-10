'use client';

import { useState, useTransition } from 'react';
import { CalendarCheck2, CalendarClock, CalendarOff, Check } from 'lucide-react';
import { formatSlot, type ProposalStatus } from '@/lib/schedule-proposal-shared';
import { acceptProposalSlot, declineProposal } from './actions';

type Slot = { iso: string; open: boolean };

const STATUS_LABEL: Record<Exclude<ProposalStatus, 'PENDING'>, string> = {
    ACCEPTED: 'Aceptada',
    DECLINED: 'No le va ningún hueco',
    SUPERSEDED: 'Sustituida',
};

/**
 * Tarjeta de propuesta de horario en el hilo del chat (Hito 7.2). Quien la
 * recibe acepta un hueco con un clic o pulsa «Ninguno me va». `open` de cada
 * hueco y `canAnswer` llegan calculados del servidor.
 */
export default function ScheduleProposalCard({
    messageId,
    slots,
    status,
    selectedIso,
    isMine,
    canAnswer,
    otherUserName,
}: {
    messageId: string;
    slots: Slot[];
    status: ProposalStatus;
    selectedIso: string | null;
    isMine: boolean;
    canAnswer: boolean;
    otherUserName: string;
}) {
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [, startTransition] = useTransition();
    const pending = status === 'PENDING';
    const inactive = status === 'DECLINED' || status === 'SUPERSEDED';

    const run = (key: string, action: () => Promise<{ ok: boolean; error?: string }>) => {
        setError(null);
        setBusy(key);
        startTransition(async () => {
            const result = await action();
            setBusy(null);
            if (!result.ok) setError(result.error ?? 'No se ha podido completar.');
        });
    };

    const Icon = status === 'ACCEPTED' ? CalendarCheck2 : status === 'DECLINED' ? CalendarOff : CalendarClock;

    return (
        <div
            className={`w-full rounded-2xl border p-3.5 text-sm ${
                inactive
                    ? 'border-slate-200 bg-slate-50 text-slate-500'
                    : status === 'ACCEPTED'
                      ? 'border-emerald-200 bg-emerald-50 text-slate-800'
                      : 'border-indigo-200 bg-white text-slate-800'
            } ${isMine ? 'rounded-br-xs' : 'rounded-bl-xs'}`}
        >
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span>Propuesta de horario</span>
                {!pending && (
                    <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            status === 'ACCEPTED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                    >
                        {STATUS_LABEL[status]}
                    </span>
                )}
            </p>

            <ul className="mt-2.5 space-y-2">
                {slots.map((slot) => {
                    const chosen = selectedIso === slot.iso;
                    const label = formatSlot(slot.iso);
                    const showButton = pending && canAnswer && slot.open;
                    return (
                        <li
                            key={slot.iso}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                                chosen ? 'border-emerald-300 bg-white font-semibold text-emerald-900' : 'border-slate-200 bg-white/70'
                            } ${status === 'ACCEPTED' && !chosen ? 'opacity-60' : ''}`}
                        >
                            <span className="flex items-center gap-1.5 first-letter:uppercase">
                                {chosen && <Check aria-hidden="true" className="size-4 text-emerald-600" />}
                                <span className={inactive || (pending && !slot.open) ? 'line-through decoration-slate-400' : ''}>
                                    {label}
                                </span>
                                {chosen && <span className="sr-only">(elegido)</span>}
                                {pending && !slot.open && <span className="text-xs text-slate-500 no-underline">ya pasó</span>}
                            </span>
                            {showButton && (
                                <button
                                    type="button"
                                    onClick={() => run(slot.iso, () => acceptProposalSlot(messageId, slot.iso))}
                                    disabled={busy !== null}
                                    aria-label={`Aceptar este hueco: ${label}`}
                                    className="tap w-full sm:w-auto rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60 cursor-pointer"
                                >
                                    {busy === slot.iso ? 'Aceptando…' : 'Aceptar este hueco'}
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>

            {error && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                    {error}
                </p>
            )}

            {pending && canAnswer && (
                <button
                    type="button"
                    onClick={() => run('decline', () => declineProposal(messageId))}
                    disabled={busy !== null}
                    className="tap mt-2.5 text-xs font-medium text-slate-600 underline hover:text-slate-900 disabled:opacity-60 cursor-pointer"
                >
                    {busy === 'decline' ? 'Enviando…' : 'Ninguno me va'}
                </button>
            )}
            {pending && isMine && (
                <p className="mt-2.5 text-xs text-slate-500">Esperando respuesta de {otherUserName}.</p>
            )}
        </div>
    );
}
