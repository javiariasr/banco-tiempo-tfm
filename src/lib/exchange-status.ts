import type { ExchangeStatus } from '@prisma/client';
import { AlertTriangle, CheckCircle2, Clock, Handshake, XCircle } from 'lucide-react';
import type { StatusBadgeDef } from '@/components/StatusBadge';

/** Estados de un intercambio, comunes a /exchanges y a la sala (Hito 5, G-13) */
export const EXCHANGE_STATUS_BADGES: Record<ExchangeStatus, StatusBadgeDef> = {
    PENDING: { label: 'Pendiente de respuesta', style: 'bg-amber-100 text-amber-800', icon: Clock },
    ACCEPTED: { label: 'Aceptado', style: 'bg-blue-100 text-blue-800', icon: Handshake },
    COMPLETED: { label: 'Completado', style: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
    CANCELLED: { label: 'Cancelado', style: 'bg-slate-100 text-slate-600', icon: XCircle },
    DISPUTED: { label: 'En disputa', style: 'bg-red-100 text-red-800', icon: AlertTriangle },
};
