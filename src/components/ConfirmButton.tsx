'use client';

import { useState, type ReactNode } from 'react';
import SubmitButton from '@/components/SubmitButton';

/**
 * Acción que no se puede deshacer, confirmada en dos pasos y en línea
 * (Hito 5, G-01). El primer toque muestra la pregunta con las consecuencias;
 * el segundo envía el formulario en el que está metido.
 *
 * - El estilo de peligro se ve siempre, no solo con el ratón encima (regla del
 *   proyecto: nada puede depender solo del hover).
 * - Al abrir la confirmación, el foco va a «No»: un toque o un Intro despistado
 *   no ejecuta nada (Nielsen n.º 5, Prevención de errores).
 *
 * Tiene que estar dentro de un <form action={...}>.
 */
type Tone = 'danger' | 'primary' | 'neutral';

const TRIGGER: Record<Tone, string> = {
    danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
    primary: 'bg-emerald-600 text-white hover:bg-emerald-700',
    neutral: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
};
const CONFIRM: Record<Tone, string> = {
    danger: 'bg-red-600 text-white hover:bg-red-700',
    primary: 'bg-emerald-600 text-white hover:bg-emerald-700',
    neutral: 'bg-slate-900 text-white hover:bg-indigo-600',
};

export default function ConfirmButton({
    children,
    question,
    confirmLabel,
    pendingLabel = 'Un momento…',
    cancelLabel = 'No',
    tone = 'danger',
    className = '',
    name,
    value,
    disabled,
}: {
    /** Texto del botón inicial */
    children: ReactNode;
    /** Pregunta con las consecuencias: «Se devolverán 2 h a Ana.» */
    question: ReactNode;
    /** Texto del botón que ejecuta: «Sí, cancelar» */
    confirmLabel: string;
    pendingLabel?: string;
    cancelLabel?: string;
    tone?: Tone;
    /** Clases de tamaño y forma del botón inicial (el color lo pone el tono) */
    className?: string;
    /** Para formularios con varios botones: se envían como los de un <button> normal */
    name?: string;
    value?: string;
    disabled?: boolean;
}) {
    const [open, setOpen] = useState(false);

    if (!open) {
        return (
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-expanded={false}
                disabled={disabled}
                className={`tap transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${TRIGGER[tone]} ${className}`}
            >
                {children}
            </button>
        );
    }

    return (
        <div
            role="group"
            aria-label="Confirmación"
            className={`w-full rounded-xl border p-3.5 space-y-3 text-left ${
                tone === 'danger'
                    ? 'border-red-200 bg-red-50'
                    : tone === 'primary'
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50'
            }`}
        >
            <p className="text-sm text-slate-800" aria-live="polite">
                {question}
            </p>
            <div className="flex flex-wrap gap-2">
                <SubmitButton
                    name={name}
                    value={value}
                    pendingLabel={pendingLabel}
                    className={`tap inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${CONFIRM[tone]}`}
                >
                    {confirmLabel}
                </SubmitButton>
                <button
                    type="button"
                    ref={(el) => el?.focus()}
                    onClick={() => setOpen(false)}
                    className="tap px-4 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition cursor-pointer"
                >
                    {cancelLabel}
                </button>
            </div>
        </div>
    );
}
