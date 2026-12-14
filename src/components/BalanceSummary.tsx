import { Star } from 'lucide-react';
import HoursExplainer from '@/components/HoursExplainer';
import { formatHours, formatRating } from '@/lib/format';

/**
 * Resumen compacto de saldo y reputación, el mismo en el perfil y en
 * /exchanges (Hito 5, P-02): una tarjeta con tres cifras en fila, también en el
 * móvil. Nielsen n.º 4 (Consistencia) y n.º 8 (Minimalismo).
 */
export default function BalanceSummary({
    availableHours,
    heldHours,
    rating,
    explainerId,
}: {
    availableHours: number;
    heldHours: number;
    rating: { avg: number; count: number };
    /** id único para la explicación de las horas reservadas */
    explainerId: string;
}) {
    const cell = 'min-w-0 px-3 sm:px-5';
    const label = 'text-xs font-medium text-slate-600';
    return (
        <dl className="grid h-24 grid-cols-3 content-center divide-x divide-line rounded-2xl bg-white text-ink shadow-lift lg:w-[26rem]">
            <div className={cell}>
                <dt className={label}>Disponible</dt>
                <dd className="text-gradient w-fit text-xl font-extrabold sm:text-2xl">{formatHours(availableHours)}</dd>
            </div>
            <div className={cell}>
                <dt className={label}>Reservadas</dt>
                <dd className="text-xl font-extrabold text-amber-700 sm:text-2xl">{formatHours(heldHours)}</dd>
                <dd className="leading-none">
                    <HoursExplainer id={explainerId} label="¿Qué son?" />
                </dd>
            </div>
            <div className={cell}>
                <dt className={label}>Reputación</dt>
                {rating.count > 0 ? (
                    <dd className="flex items-center gap-1 text-xl font-extrabold sm:text-2xl">
                        <Star aria-hidden="true" className="size-4 shrink-0 fill-amber-500 text-amber-500 sm:size-5" />
                        {formatRating(rating.avg)}
                        <span className="text-xs font-medium text-slate-600">({rating.count})</span>
                    </dd>
                ) : (
                    <dd className="text-sm font-semibold text-slate-600">Sin valoraciones</dd>
                )}
            </div>
        </dl>
    );
}
