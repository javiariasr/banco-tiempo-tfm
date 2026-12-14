import { Zap } from 'lucide-react';
import SubmitButton from '@/components/SubmitButton';
import { AVAILABLE_TODAY_MAX_HOURS } from '@/lib/available-today';
import { setAvailableToday } from './available-today-actions';

/**
 * Interruptor «Disponible hoy» en /profile (Hito 7.3). Formulario de servidor
 * (funciona sin JavaScript). `untilLabel` llega calculado del servidor.
 */
export default function AvailableTodayCard({ untilLabel }: { untilLabel: string | null }) {
    const active = Boolean(untilLabel);

    return (
        <section
            aria-labelledby="available-today-title"
            className={`rounded-3xl border p-5 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                active ? 'bg-amber-50 border-amber-300' : 'bg-white border-line'
            }`}
        >
            <div className="flex items-start gap-3 min-w-0">
                <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${
                        active ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-600'
                    }`}
                >
                    <Zap className="size-5" />
                </span>
                <div className="min-w-0">
                    <h2 id="available-today-title" className="text-base font-bold tracking-tight text-ink">
                        {active ? untilLabel : 'Disponible hoy'}
                    </h2>
                    <p className="text-sm text-slate-600">
                        {active
                            ? 'Tus servicios aparecen en el filtro «Disponibles hoy» del catálogo. Se apagará solo a esa hora.'
                            : `Avisa de que puedes ayudar hoy mismo. Dura hasta las 23:59 o ${AVAILABLE_TODAY_MAX_HOURS} horas, lo que llegue antes.`}
                    </p>
                </div>
            </div>

            <form action={setAvailableToday.bind(null, !active)} className="shrink-0">
                <SubmitButton
                    pendingLabel={active ? 'Apagando…' : 'Activando…'}
                    className={`tap w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                        active
                            ? 'border border-amber-400 bg-white text-amber-900 hover:bg-amber-100'
                            : 'bg-brand-600 text-white hover:bg-brand-700'
                    }`}
                >
                    {active ? 'Ya no estoy disponible' : 'Estoy disponible hoy'}
                </SubmitButton>
            </form>
        </section>
    );
}
