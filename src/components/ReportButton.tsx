import { Flag } from 'lucide-react';
import { ReportReason } from '@prisma/client';
import { createReport, type ReportTargetType } from '@/app/reports/actions';
import { REPORT_DETAILS_MAX, REPORT_REASON_LABELS } from '@/lib/reports';
import SubmitButton from '@/components/SubmitButton';

/**
 * Botón «Denunciar» con formulario en una ventana emergente (API popover):
 * funciona igual en móvil que en escritorio y no necesita JavaScript propio.
 * Mostrar solo a usuarios con sesión que no sean autores del contenido.
 */
export default function ReportButton({
    targetType,
    targetId,
    alreadyReported,
}: {
    targetType: ReportTargetType;
    targetId: string;
    alreadyReported: boolean;
}) {
    if (alreadyReported) {
        return (
            <p className="text-xs text-slate-600 text-center">
                Ya has denunciado este contenido. Lo está revisando moderación.
            </p>
        );
    }

    const popoverId = `report-${targetId}`;
    const what = targetType === 'service' ? 'este servicio' : 'esta petición';

    return (
        <>
            <button
                type="button"
                popoverTarget={popoverId}
                className="tap w-full py-2 text-xs font-medium text-slate-600 hover:text-red-700 cursor-pointer inline-flex items-center justify-center gap-1.5 align-top"
            >
                <Flag aria-hidden="true" className="size-3.5 shrink-0" />
                Denunciar {what}
            </button>

            <div
                id={popoverId}
                popover="auto"
                role="dialog"
                aria-label={`Denunciar ${what}`}
                className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-line bg-white p-5 text-ink shadow-lift backdrop:bg-slate-900/40"
            >
                <form action={createReport.bind(null, targetType, targetId)} className="space-y-4">
                    <div>
                        <h2 className="text-lg font-bold tracking-tight text-ink">Denunciar {what}</h2>
                        <p className="text-xs text-slate-600 mt-1">
                            El equipo de moderación lo revisará. Tu denuncia es confidencial: el autor no sabrá
                            quién la ha enviado.
                        </p>
                    </div>

                    <fieldset className="space-y-2">
                        <legend className="text-sm font-medium text-slate-700 mb-1">Motivo</legend>
                        {Object.values(ReportReason).map((reason, i) => (
                            <label
                                key={reason}
                                className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 has-checked:border-brand-400 has-checked:bg-brand-50 cursor-pointer"
                            >
                                <input type="radio" name="reason" value={reason} required defaultChecked={i === 0} className="size-4" />
                                {REPORT_REASON_LABELS[reason]}
                            </label>
                        ))}
                    </fieldset>

                    <label className="block text-sm font-medium text-slate-700">
                        Detalles (opcional)
                        <textarea
                            name="details"
                            rows={3}
                            maxLength={REPORT_DETAILS_MAX}
                            placeholder="Cuéntanos qué ocurre..."
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                        />
                    </label>

                    <div className="flex gap-2">
                        <button
                            type="button"
                            popoverTarget={popoverId}
                            popoverTargetAction="hide"
                            className="tap flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <SubmitButton
                            pendingLabel="Enviando…"
                            className="tap flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer"
                        >
                            Enviar denuncia
                        </SubmitButton>
                    </div>
                </form>
            </div>
        </>
    );
}
