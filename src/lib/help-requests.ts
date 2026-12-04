import { HelpOfferStatus, HelpRequestStatus } from '@prisma/client';

/** Mismas categorías que los servicios, para reutilizar los filtros del marketplace. */
export const HELP_REQUEST_CATEGORIES = ['Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'];

/** Tramos de horas que se pueden ofrecer (0.5 h a 10 h en pasos de 0.5 h). */
export const HELP_REQUEST_HOURS_OPTIONS = Array.from({ length: 20 }, (_, i) => (i + 1) * 0.5);

export const HELP_REQUEST_STATUS_BADGES: Record<HelpRequestStatus, { label: string; style: string }> = {
    OPEN: { label: '🙋 Abierta', style: 'bg-emerald-100 text-emerald-800' },
    MATCHED: { label: '🤝 Ayudante asignado', style: 'bg-indigo-100 text-indigo-800' },
    CLOSED: { label: '🔒 Cerrada', style: 'bg-slate-200 text-slate-700' },
};

export const HELP_OFFER_STATUS_BADGES: Record<HelpOfferStatus, { label: string; style: string }> = {
    PENDING: { label: '⏳ Pendiente', style: 'bg-amber-100 text-amber-800' },
    ACCEPTED: { label: '✅ Elegida', style: 'bg-emerald-100 text-emerald-800' },
    WITHDRAWN: { label: '↩️ Retirada', style: 'bg-slate-100 text-slate-500' },
};
