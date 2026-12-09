'use client';

import { useState, type InputHTMLAttributes } from 'react';

/**
 * Contraseña con botón «Mostrar» (Hito 5, L-02). En el móvil es fácil
 * equivocarse escribiendo a ciegas; el botón indica su estado con aria-pressed.
 * Nielsen n.º 5 (Prevención de errores); WCAG 3.3.2.
 */
export default function PasswordInput({
    id,
    className = '',
    ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { id: string }) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="relative">
            <input {...rest} id={id} type={visible ? 'text' : 'password'} className={`${className} pr-24 max-lg:min-h-11`} />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-pressed={visible}
                aria-controls={id}
                className="absolute inset-y-0 right-0 min-w-11 px-3 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
            >
                {visible ? 'Ocultar' : 'Mostrar'}
                <span className="sr-only"> la contraseña</span>
            </button>
        </div>
    );
}
