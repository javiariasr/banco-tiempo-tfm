import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * Etiqueta redondeada (Hito 8): duración, categoría, modalidad y avisos cortos.
 * El icono es decorativo; el significado va siempre en el texto.
 */
export type ChipTone = 'ink' | 'brand' | 'violet' | 'neutral' | 'amber' | 'emerald' | 'rose';

const TONES: Record<ChipTone, string> = {
    ink: 'bg-ink text-white',
    brand: 'bg-brand-50 text-brand-700',
    violet: 'bg-violet-50 text-violet-700',
    neutral: 'bg-slate-100 text-slate-600',
    amber: 'bg-amber-50 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    rose: 'bg-rose-100 text-rose-800',
};

export default function Chip({
    tone = 'neutral',
    icon: Icon,
    children,
    className = '',
}: {
    tone?: ChipTone;
    icon?: LucideIcon;
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]} ${className}`}
        >
            {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />}
            {children}
        </span>
    );
}
