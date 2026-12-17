import type { ReactNode } from 'react';
import { Ban, CheckCircle2, CircleAlert, Info, type LucideIcon } from 'lucide-react';

/**
 * Recuadro de aviso (Hito 5, G-07).
 *
 * - error:   role="alert"  → el lector de pantalla lo anuncia en cuanto aparece.
 * - success: role="status" → se anuncia sin interrumpir (cortesía).
 * - info:    sin rol; información fija de la página (no es un mensaje de estado).
 * - blocked: sin rol; contenido retirado por moderación (Hito 8).
 *
 * WCAG 4.1.3 (Mensajes de estado) y 3.3.1 (Identificación de errores).
 */
type Variant = 'error' | 'success' | 'info' | 'blocked';

const STYLES: Record<Variant, string> = {
    error: 'bg-red-50 border-red-200 text-red-800',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    info: 'bg-slate-50 border-slate-200 text-slate-700',
    blocked: 'bg-red-50 border-red-200 text-red-800',
};

const ROLES: Record<Variant, 'alert' | 'status' | undefined> = {
    error: 'alert',
    success: 'status',
    info: undefined,
    blocked: undefined,
};

const ICONS: Record<Variant, LucideIcon> = { error: CircleAlert, success: CheckCircle2, info: Info, blocked: Ban };

export default function Alert({
    variant,
    children,
    className = '',
}: {
    variant: Variant;
    children: ReactNode;
    className?: string;
}) {
    const Icon = ICONS[variant];
    return (
        <div role={ROLES[variant]} className={`flex items-start gap-2.5 p-3.5 rounded-2xl border text-sm ${STYLES[variant]} ${className}`}>
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    );
}
