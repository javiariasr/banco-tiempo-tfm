import type { TransactionType } from '@prisma/client';
import Link from 'next/link';
import { formatHours } from '@/lib/format';
import { MINUS, TRANSACTION_LABELS, displayTransactionDescription, transferCounterpartPrefix } from '@/lib/hours-vocabulary';

export interface TransactionItem {
    id: string;
    amount: number;
    type: TransactionType;
    description: string | null;
    exchangeId?: string | null;
    /** La otra persona de una transferencia entre compañeros (Hito 7.6) */
    counterpart?: { id: string; name: string } | null;
    createdAt: Date;
}

export default function TransactionHistory({
    transactions,
}: {
    transactions: TransactionItem[];
}) {
    return (
        <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-card space-y-5">
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-lg font-bold tracking-tight text-ink">
                        Historial de movimientos de tiempo
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                        Todo lo que ha entrado y salido de tu saldo: cobros, pagos, reservas, devoluciones y transferencias.
                    </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                    {transactions.length} {transactions.length === 1 ? 'movimiento' : 'movimientos'}
                </span>
            </div>

            {transactions.length === 0 ? (
                <div className="text-center py-8 border border-dashed border-slate-300 rounded-2xl">
                    <p className="text-sm text-slate-600">
                        Aún no tienes movimientos registrados en tu cuenta.
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-line border border-line rounded-2xl overflow-hidden">
                    {transactions.map((tx) => {
                        const config = TRANSACTION_LABELS[tx.type];

                        // Todos los asientos se guardan en positivo: el signo depende del tipo
                        // (mismo criterio que el extracto de «Mis intercambios»).
                        const isPositive = !config.outgoing;
                        const formattedDate = new Intl.DateTimeFormat('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Europe/Madrid',
                        }).format(new Date(tx.createdAt));

                        return (
                            <div
                                key={tx.id}
                                className="p-4 bg-white hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${config.badgeClass}`}
                                        >
                                            {config.label}
                                        </span>
                                        <span className="text-xs text-slate-600">{formattedDate}</span>
                                    </div>
                                    {tx.counterpart && (
                                        <p className="text-xs text-slate-600">
                                            {transferCounterpartPrefix(tx.type)}{' '}
                                            <Link href={`/users/${tx.counterpart.id}`} className="font-semibold text-slate-800 hover:text-brand-700 hover:underline">
                                                {tx.counterpart.name}
                                            </Link>
                                        </p>
                                    )}
                                    <p className="text-sm text-slate-800 font-medium sm:truncate">
                                        {tx.counterpart && '«'}
                                        {tx.exchangeId ? (
                                            <Link href={`/exchanges/${tx.exchangeId}`} className="hover:text-brand-700 hover:underline">
                                                {displayTransactionDescription(tx.description, tx.type)}
                                            </Link>
                                        ) : (
                                            displayTransactionDescription(tx.description, tx.type)
                                        )}
                                        {tx.counterpart && '»'}
                                    </p>
                                </div>

                                <div className="shrink-0 self-end sm:self-center">
                                    <span
                                        className={`whitespace-nowrap text-sm font-bold px-3 py-1 rounded-full ${isPositive
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : 'bg-rose-50 text-rose-700'
                                            }`}
                                    >
                                        {isPositive ? '+' : MINUS}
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