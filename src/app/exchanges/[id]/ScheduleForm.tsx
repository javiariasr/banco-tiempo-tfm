'use client';

import { useState, useSyncExternalStore } from 'react';
import { scheduleExchange } from './actions';
import SubmitButton from '@/components/SubmitButton';

const emptySubscribe = () => () => {};

function toLocalDateTimeValue(isoString: string): string {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const offsetMinutes = date.getTimezoneOffset();
    const localDate = new Date(date.getTime() - offsetMinutes * 60000);
    return localDate.toISOString().slice(0, 16);
}

export default function ScheduleForm({
    exchangeId,
    initialScheduledAt,
}: {
    exchangeId: string;
    initialScheduledAt: string | null;
}) {
    const isClient = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false
    );
    const [draftValue, setDraftValue] = useState<string | null>(null);

    const defaultLocalValue =
        isClient && initialScheduledAt ? toLocalDateTimeValue(initialScheduledAt) : '';
    const localValue = draftValue ?? defaultLocalValue;
    // Fecha mínima: ahora (solo en el navegador, con su zona horaria). Así el
    // selector del móvil no ofrece fechas pasadas.
    const minValue = isClient ? toLocalDateTimeValue(new Date().toISOString()) : undefined;

    const isoValue = localValue
        ? (() => {
              const parsed = new Date(localValue);
              return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
          })()
        : '';

    return (
        <form
            action={scheduleExchange.bind(null, exchangeId)}
            className="flex flex-wrap items-end gap-3"
        >
            <input type="hidden" name="scheduledAtIso" value={isoValue} />

            <div className="flex-1 min-w-56">
                <label
                    htmlFor="scheduledAt"
                    className="block text-xs font-medium text-slate-700 mb-1"
                >
                    {initialScheduledAt
                        ? 'Reprogramar fecha y hora de la sesión'
                        : 'Acordar fecha y hora de la sesión'}
                </label>
                <input
                    id="scheduledAt"
                    name="scheduledAt"
                    type="datetime-local"
                    required
                    min={minValue}
                    value={localValue}
                    onChange={(e) => setDraftValue(e.target.value)}
                    className="w-full min-h-11 appearance-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
            </div>

            <SubmitButton
                pendingLabel="Guardando…"
                className="min-h-11 lg:min-h-0 bg-indigo-600 text-white text-xs font-medium px-4 py-2.5 rounded-lg hover:bg-indigo-700 transition cursor-pointer"
            >
                {initialScheduledAt ? 'Actualizar fecha' : 'Guardar fecha'}
            </SubmitButton>
        </form>
    );
}
