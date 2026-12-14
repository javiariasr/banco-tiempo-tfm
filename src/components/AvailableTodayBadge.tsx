import { Zap } from 'lucide-react';
import { availableTodayLabel } from '@/lib/available-today';

/**
 * Etiqueta «Disponible hoy hasta las 16:00» (Hito 7.3). No pinta nada si la
 * persona no lo ha activado o ya ha caducado. Se usa en componentes de
 * servidor que ya han llamado a connection(), así que puede leer la hora.
 */
export default function AvailableTodayBadge({
    until,
    size = 'sm',
}: {
    until: Date | string | null | undefined;
    size?: 'xs' | 'sm';
}) {
    const label = availableTodayLabel(until);
    if (!label) return null;
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 font-semibold text-amber-800 ${
                size === 'xs' ? 'px-1.5 py-0.5 text-xs' : 'px-2.5 py-1 text-xs sm:text-sm'
            }`}
        >
            <Zap aria-hidden="true" className={size === 'xs' ? 'size-3.5 shrink-0' : 'size-4 shrink-0'} />
            {label}
        </span>
    );
}
