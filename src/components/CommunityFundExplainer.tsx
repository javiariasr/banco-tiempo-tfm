import Link from 'next/link';
import {
    computeWorkshopSplit,
    formatHours,
    fundThreshold,
    PROVIDER_CAP_MULTIPLIER,
} from '@/lib/workshop-rules';

const cap = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(PROVIDER_CAP_MULTIPLIER);

/**
 * Explicación del Fondo Comunitario en lenguaje sencillo.
 * - Con `durationHours` y `maxParticipants`, añade una tabla con las cifras
 *   reales de ese taller (para el ponente y para quien reserva).
 * - Sin ellos, explicación general (por ejemplo, en /impact).
 */
export default function CommunityFundExplainer({
    durationHours,
    maxParticipants,
    bookedCount,
    compact = false,
    id = 'fondo',
}: {
    durationHours?: number;
    maxParticipants?: number;
    bookedCount?: number;
    compact?: boolean;
    id?: string;
}) {
    const hasWorkshop = durationHours !== undefined && maxParticipants !== undefined;

    // Filas de ejemplo: 1 asistente, el umbral del fondo, las reservas actuales y el aforo completo
    const rows = hasWorkshop
        ? [...new Set([1, Math.min(fundThreshold(), maxParticipants), bookedCount ?? 0, maxParticipants])]
            .filter((n) => n >= 1 && n <= maxParticipants)
            .sort((a, b) => a - b)
            .map((n) => ({ n, ...computeWorkshopSplit(durationHours, n) }))
        : [];

    return (
        <section id={id} className="scroll-mt-20 rounded-3xl border border-violet-200 bg-violet-50/60 p-5 sm:p-6 space-y-3 text-sm text-slate-700">
            <h2 className="text-lg font-bold tracking-tight text-violet-950">¿Qué es el Fondo Comunitario?</h2>

            <p>
                En un taller, una persona enseña a muchas a la vez. Si cobrara una hora por cada asistente, con un solo
                taller podría acumular muchísimas horas y la hora dejaría de valer lo mismo para todos.
            </p>
            <p>
                Por eso <strong>el ponente cobra, como máximo, {cap} veces la duración del taller</strong> (la sesión más
                su preparación). <strong>Las horas que sobran no se pierden:</strong> van al <strong>Fondo Comunitario</strong>,
                una bolsa común de horas de toda la comunidad.
            </p>
            {!compact && (
                <ul className="list-disc pl-5 space-y-1">
                    <li>Cada asistente paga siempre lo mismo: la duración del taller.</li>
                    <li>
                        Con pocos asistentes (hasta {fundThreshold() - 1}) el ponente cobra todo, como en una clase
                        normal. A partir de {fundThreshold()} asistentes, una parte va al fondo.
                    </li>
                    <li>
                        El reparto se hace cuando cada asistente confirma que el taller se ha celebrado, con las plazas
                        que había reservadas al empezar.
                    </li>
                    <li>
                        Por ahora el fondo solo acumula horas. Su saldo es público en{' '}
                        <Link href="/impact#fondo-comunitario" className="text-brand-700 underline">
                            Impacto
                        </Link>
                        .
                    </li>
                </ul>
            )}

            {hasWorkshop && (
                <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-violet-950">
                        En este taller ({formatHours(durationHours)} por asistente):
                    </p>
                    <div className="overflow-x-auto -mx-1">
                        <table className="w-full text-xs bg-white rounded-xl overflow-hidden">
                            <thead className="bg-violet-100/70 text-violet-950">
                                <tr>
                                    <th className="text-left font-semibold px-2.5 py-2">Asistentes</th>
                                    <th className="text-left font-semibold px-2.5 py-2">Pagan en total</th>
                                    <th className="text-left font-semibold px-2.5 py-2">Ponente</th>
                                    <th className="text-left font-semibold px-2.5 py-2">Fondo</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr
                                        key={r.n}
                                        className={`border-t border-violet-100 ${r.n === bookedCount ? 'bg-amber-50 font-semibold' : ''}`}
                                    >
                                        <td className="px-2.5 py-1.5">
                                            {r.n}
                                            {r.n === bookedCount ? ' (ahora)' : r.n === maxParticipants ? ' (lleno)' : ''}
                                        </td>
                                        <td className="px-2.5 py-1.5">{formatHours(r.paidTotal)}</td>
                                        <td className="px-2.5 py-1.5">{formatHours(r.providerTotal)}</td>
                                        <td className="px-2.5 py-1.5 text-violet-800">{formatHours(r.fundTotal)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-xs text-slate-600">
                        El ponente nunca pasa de {formatHours(PROVIDER_CAP_MULTIPLIER * durationHours)}. Las cifras se
                        redondean a centésimas de hora y los restos del redondeo van al fondo.
                    </p>
                </div>
            )}
        </section>
    );
}
