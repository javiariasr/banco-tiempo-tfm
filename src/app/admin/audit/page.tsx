import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { ArrowLeftRight, CircleCheck, Scale, TriangleAlert, Users } from 'lucide-react';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import StatTile from '@/components/StatTile';
import Alert from '@/components/Alert';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { auditLedger } from '@/lib/ledger-audit';
import { formatHours } from '@/lib/format';
import { ListSkeleton } from '@/components/Skeletons';

const fmt = (h: number) => `${formatHours(h)}`;
const fmtDiff = (h: number) => (Math.abs(h) < 0.001 ? '—' : `${h > 0 ? '+' : ''}${formatHours(h)}`);

async function AuditContent() {
    await connection();
    await requireAdminUser();
    const audit = await auditLedger();
    const { global } = audit;
    const allOk = audit.discrepancies.length === 0 && global.balanced;

    return (
        <div className="space-y-6">
            <AdminNav active="audit" />

            <section aria-label="Resumen de la auditoría" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatTile icon={Users} label="Usuarios revisados" value={audit.checkedUsers} />
                <StatTile icon={ArrowLeftRight} tone="violet" label="Movimientos" value={audit.totalTransactions} />
                <StatTile
                    icon={Scale}
                    tone={audit.discrepancies.length ? 'rose' : 'emerald'}
                    label="Saldos descuadrados"
                    value={audit.discrepancies.length}
                />
                <StatTile
                    icon={global.balanced ? CircleCheck : TriangleAlert}
                    tone={global.balanced ? 'emerald' : 'rose'}
                    label="Conservación global"
                    value={global.balanced ? 'Cuadra' : 'Descuadre'}
                />
            </section>

            <section className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-2">
                <h2 className="text-lg font-bold tracking-tight text-ink">Conservación global de horas</h2>
                <p className="text-sm text-slate-700">
                    Emitidas {fmt(global.emitted)} = en circulación {fmt(global.circulating)} + reservadas{' '}
                    {fmt(global.held)} + Fondo Comunitario {fmt(global.fund)}
                </p>
                <p className="text-xs text-slate-600">
                    Puede cuadrar en total aunque haya saldos individuales descuadrados (por ejemplo, si una persona
                    tiene horas de más y otra de menos). Por eso se revisa también usuario a usuario.
                </p>
            </section>

            <section className="space-y-3">
                <h2 className="text-lg font-bold tracking-tight text-ink">Saldos que no coinciden con sus movimientos</h2>

                {allOk || audit.discrepancies.length === 0 ? (
                    <Alert variant="success">Todos los saldos coinciden con sus movimientos.</Alert>
                ) : (
                    <ul className="space-y-3">
                        {audit.discrepancies.map((d) => (
                            <li
                                key={d.userId}
                                className="rounded-3xl border border-red-200 bg-white p-5 sm:p-8 shadow-card space-y-3"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <Link
                                            href={`/users/${d.userId}`}
                                            className="tap-area text-lg font-bold tracking-tight text-ink hover:text-brand-700"
                                        >
                                            {d.name}
                                        </Link>
                                        <p className="text-xs text-slate-600 break-all">{d.email}</p>
                                    </div>
                                    <span className="text-xs text-slate-600">{d.transactionCount} movimientos</span>
                                </div>

                                {/* Tabla compacta que cabe en móvil: 3 columnas cortas */}
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-xs text-slate-600 text-left">
                                            <th className="font-medium py-1"></th>
                                            <th className="font-medium py-1">Guardado</th>
                                            <th className="font-medium py-1">Según movimientos</th>
                                            <th className="font-medium py-1">Diferencia</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-slate-800">
                                        <tr className="border-t border-slate-100">
                                            <td className="py-1.5 text-xs text-slate-600">Disponible</td>
                                            <td>{fmt(d.storedAvailable)}</td>
                                            <td>{fmt(d.ledgerAvailable)}</td>
                                            <td className="font-semibold text-red-700">{fmtDiff(d.diffAvailable)}</td>
                                        </tr>
                                        <tr className="border-t border-slate-100">
                                            <td className="py-1.5 text-xs text-slate-600">Reservado</td>
                                            <td>{fmt(d.storedHeld)}</td>
                                            <td>{fmt(d.ledgerHeld)}</td>
                                            <td className="font-semibold text-red-700">{fmtDiff(d.diffHeld)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </li>
                        ))}
                    </ul>
                )}

                <p className="text-xs text-slate-600">
                    Fórmulas: disponible = bono de bienvenida − reservas + devoluciones + cobros; reservado =
                    reservas − devoluciones − pagos.
                </p>
            </section>
        </div>
    );
}

export default function AdminAuditPage() {
    return (
        <PageShell width="list" className="space-y-6">
            <PageHero
                title="Auditoría del libro mayor"
                description="Reconstruye el saldo de cada persona a partir de sus movimientos y lo compara con el guardado. Es solo de lectura: no corrige nada."
            />
            <Suspense fallback={<ListSkeleton label="Calculando la auditoría…" withTitle={false} />}>
                <AuditContent />
            </Suspense>
        </PageShell>
    );
}
