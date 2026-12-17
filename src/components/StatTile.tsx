import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Cifra destacada con su etiqueta (Hito 8): impacto y consola de administración */
type Tone = 'brand' | 'violet' | 'amber' | 'emerald' | 'rose';

const TONES: Record<Tone, string> = {
    brand: 'bg-brand-50 text-brand-700',
    violet: 'bg-violet-50 text-violet-700',
    amber: 'bg-amber-50 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    rose: 'bg-rose-100 text-rose-800',
};

export default function StatTile({
    label,
    value,
    hint,
    icon: Icon,
    tone = 'brand',
}: {
    label: string;
    value: ReactNode;
    hint?: string;
    icon: LucideIcon;
    tone?: Tone;
}) {
    return (
        <div className="rounded-2xl border border-line bg-white p-4 sm:p-5 shadow-card">
            <span aria-hidden="true" className={`grid size-9 place-items-center rounded-xl ${TONES[tone]}`}>
                <Icon className="size-5" />
            </span>
            <p className="mt-3 text-xl font-extrabold tracking-tight text-ink sm:text-3xl">{value}</p>
            <p className="mt-1 text-sm text-slate-600">{label}</p>
            {hint && <p className="mt-1 text-xs text-slate-600">{hint}</p>}
        </div>
    );
}
