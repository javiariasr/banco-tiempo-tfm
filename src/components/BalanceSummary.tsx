import HoursExplainer from '@/components/HoursExplainer';
import { formatHours, formatRating } from '@/lib/format';

/**
 * Resumen compacto de saldo (y reputación), el mismo en el perfil y en
 * /exchanges (Hito 5, P-02). En el móvil las cifras van en una fila de 2 o 3
 * columnas en lugar de apilarse en tarjetas que ocupaban la primera pantalla.
 * Nielsen n.º 4 (Consistencia) y n.º 8 (Minimalismo).
 */
export default function BalanceSummary({
    availableHours,
    heldHours,
    rating,
    explainerId,
    className = '',
}: {
    availableHours: number;
    heldHours: number;
    /** Si se indica, añade la reputación como tercera cifra */
    rating?: { avg: number; count: number };
    /** id único para la explicación de las horas reservadas */
    explainerId: string;
    className?: string;
}) {
    const card = 'min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs';
    return (
        <dl className={`grid gap-2 sm:gap-3 ${rating ? 'grid-cols-3' : 'grid-cols-2'} ${className}`}>
            <div className={card}>
                <dt className="text-xs text-slate-600">Disponible</dt>
                <dd className="text-xl font-bold text-indigo-600">{formatHours(availableHours)}</dd>
            </div>
            <div className={card}>
                <dt className="text-xs text-slate-600">Reservadas</dt>
                <dd className="text-xl font-bold text-amber-700">{formatHours(heldHours)}</dd>
                <dd>
                    <HoursExplainer id={explainerId} label="¿Qué son?" />
                </dd>
            </div>
            {rating && (
                <div className={card}>
                    <dt className="text-xs text-slate-600">Reputación</dt>
                    <dd className="text-xl font-bold text-slate-900">
                        {rating.count > 0 ? (
                            <>
                                <span aria-hidden="true">⭐ </span>
                                {formatRating(rating.avg)}
                                <span className="text-xs font-medium text-slate-600"> ({rating.count})</span>
                            </>
                        ) : (
                            <span className="text-sm font-semibold text-slate-600">Sin valoraciones</span>
                        )}
                    </dd>
                </div>
            )}
        </dl>
    );
}
