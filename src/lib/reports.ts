import { ReportReason, ReportStatus } from '@prisma/client';

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
    INAPPROPRIATE: 'Contenido inapropiado u ofensivo',
    FRAUD: 'Fraude o engaño',
    SPAM: 'Spam o publicidad',
    OTHER: 'Otro motivo',
};

export const REPORT_STATUS_BADGES: Record<ReportStatus, { label: string; style: string }> = {
    OPEN: { label: 'Abierta', style: 'bg-red-100 text-red-800' },
    DISMISSED: { label: 'Desestimada', style: 'bg-slate-100 text-slate-700' },
    ACTION_TAKEN: { label: 'Contenido retirado', style: 'bg-emerald-100 text-emerald-800' },
};

export const REPORT_DETAILS_MAX = 500;
export const REPORT_NOTE_MAX = 1000;
