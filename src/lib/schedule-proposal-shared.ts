/**
 * Propuesta rápida de horario en el chat (Hito 7.2). Reglas y formato comunes
 * al servidor y al navegador (sin acceso a la base de datos).
 */
export const PROPOSAL_MAX_SLOTS = 3;
/** Cada hueco, como pronto dentro de 30 minutos… */
export const PROPOSAL_MIN_LEAD_MINUTES = 30;
/** …y como tarde dentro de 90 días */
export const PROPOSAL_MAX_DAYS_AHEAD = 90;

export type ProposalStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'SUPERSEDED';

const SLOT_FORMAT = new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
});

/** «mar, 15 dic, 17:00» en hora de Madrid */
export function formatSlot(date: Date | string): string {
    return SLOT_FORMAT.format(new Date(date));
}

/** Texto legible que se guarda como contenido del mensaje */
export function proposalSummary(slots: Date[]): string {
    return `Propuesta de horario: ${slots.map(formatSlot).join(' · ')}`;
}

/** ¿Se puede aceptar todavía este hueco? */
export function isSlotOpen(slot: Date | string, now: Date = new Date()): boolean {
    return new Date(slot).getTime() > now.getTime();
}

/**
 * Valida los huecos que llegan del formulario (fechas ISO): de 1 a 3, distintos,
 * redondeados al minuto, entre dentro de 30 minutos y dentro de 90 días.
 * Devuelve los huecos ordenados o un mensaje de error.
 */
export function parseProposalSlots(raw: unknown[], now: Date = new Date()): { slots: Date[] } | { error: string } {
    const values = raw.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
    if (values.length === 0) return { error: 'Añade al menos un hueco.' };
    if (values.length > PROPOSAL_MAX_SLOTS) return { error: `Puedes proponer como mucho ${PROPOSAL_MAX_SLOTS} huecos.` };

    const minMs = now.getTime() + PROPOSAL_MIN_LEAD_MINUTES * 60_000;
    const maxMs = now.getTime() + PROPOSAL_MAX_DAYS_AHEAD * 86_400_000;
    const slots: Date[] = [];
    for (const value of values) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return { error: 'Alguna fecha no es válida.' };
        date.setUTCSeconds(0, 0);
        if (date.getTime() < minMs) {
            return { error: `Cada hueco tiene que ser dentro de ${PROPOSAL_MIN_LEAD_MINUTES} minutos como pronto.` };
        }
        if (date.getTime() > maxMs) {
            return { error: `Cada hueco tiene que ser dentro de los próximos ${PROPOSAL_MAX_DAYS_AHEAD} días.` };
        }
        if (slots.some((s) => s.getTime() === date.getTime())) return { error: 'Hay dos huecos iguales.' };
        slots.push(date);
    }
    return { slots: slots.sort((a, b) => a.getTime() - b.getTime()) };
}
