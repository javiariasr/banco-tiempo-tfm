'use client';

import { startTransition, useEffect, type FormEvent, type RefObject } from 'react';
import type { FieldErrors } from '@/lib/form-state';
import ModalityLabel from '@/components/ModalityLabel';

/**
 * Piezas comunes de los formularios de publicación (servicio, petición de ayuda
 * y taller), para que los tres se vean y se comporten igual (Hito 5, bloque 5.7).
 *
 * Nielsen n.º 4 (Consistencia) y n.º 9 (Recuperarse de errores); WCAG 3.3.1 y 3.3.3.
 */

/** Clase de las casillas, con borde rojo si el campo tiene error */
export const fieldClass = (invalid: boolean) =>
    `mt-1 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 ${
        invalid ? 'border-red-400' : 'border-slate-300'
    }`;

/** Mensaje de error debajo de un campo; el campo lo enlaza con aria-describedby */
export function FieldError({ id, message }: { id: string; message?: string }) {
    if (!message) return null;
    return (
        <p id={id} className="mt-1 text-sm text-red-700">
            {message}
        </p>
    );
}

/**
 * Ayuda bajo un campo de texto con el contador de caracteres a la derecha
 * («42 / 100»): los límites existían pero no se veían (Hito 5, N-01).
 * El contador no se anuncia en cada pulsación; el lector lo lee como ayuda.
 */
export function CharCount({ id, length, max, hint }: { id: string; length: number; max: number; hint?: string }) {
    return (
        <p id={id} className="mt-1 flex justify-between gap-3 text-xs text-slate-600">
            <span>{hint}</span>
            <span className={`shrink-0 tabular-nums ${length > max ? 'text-red-700 font-semibold' : ''}`}>
                {length} / {max}
            </span>
        </p>
    );
}

/** aria-describedby de un campo: su ayuda (si la hay) y su error (si lo hay) */
export function describedBy(prefix: string, field: string, invalid: boolean, hint?: string) {
    return [hint, invalid ? `${prefix}-${field}-error` : null].filter(Boolean).join(' ') || undefined;
}

/** Tras un error del servidor, lleva el foco al primer campo que hay que corregir */
export function useFocusFirstError<F extends string>(
    formRef: RefObject<HTMLFormElement | null>,
    errors: FieldErrors<F>,
    order: readonly F[]
) {
    useEffect(() => {
        const first = order.find((f) => errors[f]);
        if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }, [formRef, errors, order]);
}

/**
 * Envía el formulario a la acción de useActionState SIN el restablecimiento
 * automático de React 19. Con <form action={...}>, al terminar la acción React
 * devuelve el formulario a sus valores iniciales en el DOM: los textos se
 * vuelven a pintar desde el estado, pero las casillas de opción y los
 * desplegables se quedarían en el valor por defecto aunque el estado diga otro.
 * Con onSubmit + startTransition no hay restablecimiento y todo se conserva.
 */
export function submitWithoutReset(formAction: (formData: FormData) => void) {
    return (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
    };
}

const MODALITY_OPTIONS = [
    { value: 'ONLINE' as const },
    { value: 'IN_PERSON' as const },
];

/** Modalidad con dos tarjetas de opción (el mismo control en los tres formularios) */
export function ModalityField({
    prefix,
    value,
    onChange,
    error,
}: {
    prefix: string;
    value: string;
    onChange: (value: 'ONLINE' | 'IN_PERSON') => void;
    error?: string;
}) {
    return (
        <fieldset aria-describedby={error ? `${prefix}-modality-error` : undefined}>
            <legend className="block text-sm font-semibold text-slate-800 mb-2">Modalidad</legend>
            <div className="grid grid-cols-2 gap-3">
                {MODALITY_OPTIONS.map((opt) => (
                    <label
                        key={opt.value}
                        className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-slate-50 ${
                            value === opt.value ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200'
                        }`}
                    >
                        <input
                            type="radio"
                            name="modality"
                            value={opt.value}
                            checked={value === opt.value}
                            onChange={() => onChange(opt.value)}
                            className="size-4 shrink-0 accent-brand-600"
                        />
                        <span className="whitespace-nowrap text-sm font-medium text-slate-800">
                            <ModalityLabel modality={opt.value} />
                        </span>
                    </label>
                ))}
            </div>
            <FieldError id={`${prefix}-modality-error`} message={error} />
        </fieldset>
    );
}
