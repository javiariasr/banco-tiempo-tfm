import type { ReactNode } from 'react';

/**
 * Recuadro de aviso (Hito 5, G-07).
 *
 * - error:   role="alert"  → el lector de pantalla lo anuncia en cuanto aparece.
 * - success: role="status" → se anuncia sin interrumpir (cortesía).
 * - info:    sin rol; información fija de la página (no es un mensaje de estado).
 *
 * WCAG 4.1.3 (Mensajes de estado) y 3.3.1 (Identificación de errores).
 */
type Variant = 'error' | 'success' | 'info';

const STYLES: Record<Variant, string> = {
    error: 'bg-red-50 border-red-200 text-red-800',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    info: 'bg-slate-50 border-slate-200 text-slate-700',
};

const ROLES: Record<Variant, 'alert' | 'status' | undefined> = {
    error: 'alert',
    success: 'status',
    info: undefined,
};

export default function Alert({
    variant,
    children,
    className = '',
}: {
    variant: Variant;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div role={ROLES[variant]} className={`p-3.5 rounded-xl border text-sm ${STYLES[variant]} ${className}`}>
            {children}
        </div>
    );
}
