import Link from 'next/link';
import { Check } from 'lucide-react';
import BadgeMark from '@/components/BadgeMark';
import type { BadgeProgressItem, UserBadge } from '@/lib/badges';

function formatValue(item: BadgeProgressItem, value: number) {
    return item.decimals
        ? new Intl.NumberFormat('es-ES', { minimumFractionDigits: item.decimals, maximumFractionDigits: item.decimals }).format(value)
        : String(value);
}

/**
 * Muestra las insignias de un usuario.
 * - `public`: solo las conseguidas, con las pruebas que las sustentan.
 * - `own`: todas, con el progreso de las que faltan (para el propio usuario).
 */
export default function BadgeList({
    badges,
    mode,
}: {
    badges: UserBadge[];
    mode: 'public' | 'own';
}) {
    const visible = mode === 'public' ? badges.filter((b) => b.earned) : badges;

    return (
        <div className="space-y-3">
            {visible.length === 0 ? (
                <p className="text-sm text-slate-600">Todavía no ha conseguido ninguna insignia.</p>
            ) : (
                <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {visible.map((badge) => (
                        <li
                            key={badge.key}
                            className={`rounded-2xl border p-4 space-y-2 ${badge.earned
                                    ? 'bg-amber-50/60 border-amber-200'
                                    : 'bg-canvas border-line'
                                }`}
                        >
                            <div className="flex items-center gap-3">
                                <BadgeMark badge={badge.key} size="lg" earned={badge.earned} />
                                <div>
                                    <p className="text-sm font-bold text-slate-900">{badge.name}</p>
                                    <p className={`flex items-center gap-1 text-xs font-semibold ${badge.earned ? 'text-emerald-700' : 'text-slate-600'}`}>
                                        {badge.earned && <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />}
                                        {badge.earned ? 'Conseguida' : 'En progreso'}
                                    </p>
                                </div>
                            </div>
                            <ul className="space-y-1.5">
                                {badge.progress.map((item) => {
                                    const done = item.current >= item.target;
                                    const pct = Math.min(100, Math.round((item.current / item.target) * 100));
                                    return (
                                        <li key={item.label} className="text-xs text-slate-600">
                                            <div className="flex justify-between gap-2">
                                                <span>{item.label}</span>
                                                <span className={`font-semibold ${done ? 'text-emerald-700' : 'text-slate-700'}`}>
                                                    {formatValue(item, item.current)}/{formatValue(item, item.target)}
                                                </span>
                                            </div>
                                            {mode === 'own' && !badge.earned && (
                                                <div className="h-1.5 mt-1 rounded-full bg-slate-200 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${done ? 'bg-emerald-500' : 'bg-brand-500'}`}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </li>
                    ))}
                </ul>
            )}
            <Link href="/impact#insignias" className="tap inline-block text-xs font-medium text-brand-600 hover:underline">
                ¿Cómo se consiguen las insignias? →
            </Link>
        </div>
    );
}
