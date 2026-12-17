import { Children, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import type { NextStep, TimelineStep } from '@/lib/exchange-steps';

/**
 * Línea de pasos de un intercambio (Hito 5, X-01): vertical en el móvil y
 * horizontal desde sm. El paso actual lleva aria-current="step" y cada paso
 * dice su estado también en texto (no solo con color: WCAG 1.4.1).
 */
const STATE_TEXT: Record<TimelineStep['state'], string> = {
    done: 'hecho',
    current: 'paso actual',
    upcoming: 'pendiente',
    stopped: 'detenido',
};

export function ExchangeTimeline({ steps }: { steps: TimelineStep[] }) {
    return (
        <ol aria-label="Pasos del intercambio" className="flex flex-col sm:flex-row gap-2 sm:gap-0">
            {steps.map((step, i) => {
                const isLast = i === steps.length - 1;
                const dot =
                    step.state === 'done'
                        ? 'bg-emerald-700 text-white'
                        : step.state === 'current'
                          ? 'bg-white text-brand-700 ring-2 ring-brand-600'
                          : step.state === 'stopped'
                            ? 'bg-red-600 text-white'
                            : 'bg-white text-slate-500 ring-1 ring-slate-300';
                return (
                    <li
                        key={step.key}
                        aria-current={step.state === 'current' ? 'step' : undefined}
                        className="flex sm:flex-1 sm:flex-col items-center sm:items-start gap-3 sm:gap-2 min-w-0"
                    >
                        <div className="flex sm:w-full items-center">
                            <span
                                aria-hidden="true"
                                className={`size-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${dot}`}
                            >
                                {step.state === 'done' ? (
                                    <Check className="size-4" strokeWidth={3} />
                                ) : step.state === 'stopped' ? (
                                    <X className="size-4" strokeWidth={3} />
                                ) : (
                                    i + 1
                                )}
                            </span>
                            {!isLast && (
                                <span
                                    aria-hidden="true"
                                    className={`hidden sm:block h-0.5 flex-1 mx-2 ${step.state === 'done' ? 'bg-emerald-700' : 'bg-slate-200'}`}
                                />
                            )}
                        </div>
                        <span
                            className={`text-sm ${
                                step.state === 'current'
                                    ? 'font-bold text-brand-800'
                                    : step.state === 'stopped'
                                      ? 'font-semibold text-red-800'
                                      : step.state === 'done'
                                        ? 'text-slate-800'
                                        : 'text-slate-600'
                            }`}
                        >
                            {step.label}
                            <span className="sr-only"> ({STATE_TEXT[step.state]})</span>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

const TONE: Record<NextStep['tone'], { box: string; eyebrow: string; label: string }> = {
    action: { box: 'bg-brand-50 border-brand-200', eyebrow: 'text-brand-700', label: 'Próximo paso' },
    wait: { box: 'bg-canvas border-line', eyebrow: 'text-slate-600', label: 'Próximo paso' },
    done: { box: 'bg-emerald-50 border-emerald-200', eyebrow: 'text-emerald-800', label: 'Estado' },
    stopped: { box: 'bg-canvas border-line', eyebrow: 'text-slate-600', label: 'Estado' },
};

/** Recuadro «Próximo paso» con la acción principal dentro (Hito 5, X-01) */
export function NextStepBox({ step, children }: { step: NextStep; children?: ReactNode }) {
    const tone = TONE[step.tone];
    return (
        <section aria-labelledby="next-step-title" className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${tone.box}`}>
            <div className="space-y-1">
                <p className={`text-xs font-bold uppercase tracking-wider ${tone.eyebrow}`}>{tone.label}</p>
                <h2 id="next-step-title" className="text-lg font-bold tracking-tight text-ink">
                    {step.title}
                </h2>
                <p className="text-sm text-slate-700">{step.body}</p>
            </div>
            {/* toArray descarta los false/null de las acciones condicionales */}
            {Children.toArray(children).length > 0 && <div className="flex flex-wrap gap-2">{children}</div>}
        </section>
    );
}
