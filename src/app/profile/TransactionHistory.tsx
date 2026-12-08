import { TransactionType } from '@prisma/client';
import { formatHours } from '@/lib/format';

export interface TransactionItem {
    id: string;
    amount: number;
    type: TransactionType;
    description: string | null;
    createdAt: Date;
}

const TYPE_CONFIG: Record<
    TransactionType,
    { label: string; badgeClass: string; fallbackDesc: string }
> = {
    WELCOME_BONUS: {
        label: 'Bono de bienvenida',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        fallbackDesc: 'Horas iniciales de bienvenida a ChronoShare',
    },
    INCOME: {
        label: 'Horas ganadas',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        fallbackDesc: 'Cobro por servicio prestado',
    },
    EXPENSE: {
        label: 'Horas invertidas',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        fallbackDesc: 'Pago por servicio recibido',
    },
    ESCROW_HOLD: {
        label: 'Retención Escrow',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        fallbackDesc: 'Horas retenidas al solicitar intercambio',
    },
    ESCROW_RELEASE: {
        label: 'Liberación Escrow',
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
        fallbackDesc: 'Devolución o liberación de horas retenidas',
    },
    // Los asientos del fondo no tienen usuario: no aparecen en el historial personal
    COMMUNITY_RESERVE: {
        label: 'Fondo Comunitario',
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
        fallbackDesc: 'Excedente de un taller destinado al Fondo Comunitario',
    },
};

/** Movimientos que restan del saldo disponible o pagan desde lo retenido. */
const OUTGOING_TYPES = new Set<string>(['ESCROW_HOLD', 'EXPENSE']);

export default function TransactionHistory({
    transactions,
}: {
    transactions: TransactionItem[];
}) {
    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">
                        Historial de movimientos de tiempo
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Registro auditado de tus horas ganadas, invertidas y retenidas en garantía (Escrow).
                    </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                    {transactions.length} {transactions.length === 1 ? 'movimiento' : 'movimientos'}
                </span>
            </div>

            {transactions.length === 0 ? (
                <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl">
                    <p className="text-sm text-slate-500">
                        Aún no tienes movimientos registrados en tu cuenta.
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                    {transactions.map((tx) => {
                        const config = TYPE_CONFIG[tx.type] || {
                            label: tx.type,
                            badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                            fallbackDesc: 'Movimiento de horas',
                        };

                        // Todos los asientos se guardan en positivo: el signo depende del tipo
                        // (mismo criterio que el extracto de «Mis intercambios»).
                        const isPositive = !OUTGOING_TYPES.has(tx.type);
                        const formattedDate = new Intl.DateTimeFormat('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        }).format(new Date(tx.createdAt));

                        return (
                            <div
                                key={tx.id}
                                className="p-4 bg-white hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${config.badgeClass}`}
                                        >
                                            {config.label}
                                        </span>
                                        <span className="text-xs text-slate-500">{formattedDate}</span>
                                    </div>
                                    <p className="text-sm text-slate-800 font-medium sm:truncate">
                                        {tx.description || config.fallbackDesc}
                                    </p>
                                </div>

                                <div className="shrink-0 self-end sm:self-center">
                                    <span
                                        className={`whitespace-nowrap text-sm font-bold px-3 py-1 rounded-lg ${isPositive
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : 'bg-rose-50 text-rose-700'
                                            }`}
                                    >
                                        {isPositive ? '+' : '−'}
                                        {formatHours(tx.amount)}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}