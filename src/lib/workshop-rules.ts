// Reglas puras de los talleres: sin acceso a la base de datos, para poder usarlas
// también en componentes de cliente (vista previa del reparto en el formulario).

/**
 * Talleres grupales y Fondo Comunitario.
 *
 * Cada asistente paga la duración del taller (D). El ponente cobra en total como
 * máximo PROVIDER_CAP_MULTIPLIER × D (la sesión más su preparación) y el resto
 * va al Fondo Comunitario. Con N plazas reservadas, cada reserva reparte:
 *
 *   ponente = min(D, CAP × D / N)      fondo = D − ponente
 *
 * Así, con pocos asistentes funciona como una clase normal y, con muchos, se
 * evita que una sola persona acumule muchas horas con un único taller.
 */
export const PROVIDER_CAP_MULTIPLIER = 2.5;

export const WORKSHOP_LIMITS = {
    minDuration: 0.5,
    maxDuration: 4,
    minParticipants: 2,
    maxParticipants: 30,
    /** Antelación mínima al publicar o reservar. */
    minLeadMinutes: 60,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface WorkshopSplit {
    /** Horas que recibe el ponente por cada reserva. */
    providerPerBooking: number;
    /** Horas que van al fondo por cada reserva. */
    fundPerBooking: number;
    /** Totales con `bookings` reservas. */
    providerTotal: number;
    fundTotal: number;
    paidTotal: number;
}

/** Reparto del pago de un taller con `bookings` plazas reservadas. */
export function computeWorkshopSplit(durationHours: number, bookings: number): WorkshopSplit {
    const n = Math.max(1, bookings);
    // Se redondea HACIA ABAJO a centésimas: el ponente nunca supera el tope y
    // los restos del redondeo van al fondo (el + 1e-9 evita errores de coma flotante).
    const providerPerBooking = Math.min(
        durationHours,
        Math.floor(((PROVIDER_CAP_MULTIPLIER * durationHours) / n) * 100 + 1e-9) / 100
    );
    const fundPerBooking = round2(durationHours - providerPerBooking);
    return {
        providerPerBooking,
        fundPerBooking,
        providerTotal: round2(providerPerBooking * n),
        fundTotal: round2(fundPerBooking * n),
        paidTotal: round2(durationHours * n),
    };
}

/** Número de asistentes a partir del cual una parte del pago va al fondo. */
export function fundThreshold(): number {
    return Math.floor(PROVIDER_CAP_MULTIPLIER) + 1;
}

export function hasStarted(scheduledAt: Date, now = new Date()): boolean {
    return scheduledAt.getTime() <= now.getTime();
}

const fmt = (h: number) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(h)} h`;
export const formatHours = fmt;
