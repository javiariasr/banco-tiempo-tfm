'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

/**
 * Botón de envío que muestra que la acción está en curso (Hito 5, G-02).
 *
 * Mientras el formulario se envía: se desactiva (evita el doble toque), cambia
 * el texto («Enviando…») y muestra un indicador giratorio. El texto pendiente
 * va en una región aria-live para que el lector de pantalla lo anuncie.
 * Nielsen n.º 1 (Visibilidad del estado del sistema); WCAG 4.1.3.
 *
 * Tiene que estar dentro de un <form action={...}>, o recibir `pending` del
 * formulario (los de publicación lo envían con onSubmit; ver FormField).
 */
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
    children: ReactNode;
    pendingLabel?: string;
    /** Estado de envío explícito, para formularios que no usan la prop action */
    pending?: boolean;
};

export function Spinner() {
    return (
        <span
            aria-hidden="true"
            className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
    );
}

export default function SubmitButton({
    children,
    pendingLabel = 'Enviando…',
    className = '',
    disabled,
    pending: pendingProp,
    ...rest
}: Props) {
    const formStatus = useFormStatus();
    const pending = pendingProp ?? formStatus.pending;

    return (
        <button
            {...rest}
            type="submit"
            disabled={pending || disabled}
            aria-disabled={pending || disabled}
            className={`${className} disabled:opacity-60 ${pending ? 'cursor-wait' : 'disabled:cursor-not-allowed'}`}
        >
            {pending ? (
                <span className="inline-flex items-center justify-center gap-2" aria-live="polite">
                    <Spinner />
                    {pendingLabel}
                </span>
            ) : (
                children
            )}
        </button>
    );
}
