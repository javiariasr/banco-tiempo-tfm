import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import Navbar from '@/components/Navbar';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { auditLedger } from '@/lib/ledger-audit';
import { formatHours } from '@/lib/format';

const fmt = (h: number) => `${formatHours(h)}`;
const fmtDiff = (h: number) => (Math.abs(h) < 0.001 ? '—' : `${h > 0 ? '+' : ''}${formatHours(h)}`);

async function AuditContent() {
    await connection();
    await requireAdminUser();
    const audit = await auditLedger();
    const { global } = audit;
    const allOk = audit.discrepancies.length === 0 && global.balanced;

    return (
        <div className="max-w-5xl mx-auto space-y-8">
            <AdminNav active="audit" />

            <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Consola de Administración
                </span>
                <h1 className="text-2xl font-bold text-slate-900 mt-1">🧾 Auditoría del libro mayor</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Reconstruye el saldo de cada persona a partir de sus movimientos y lo compara con el saldo
                    guardado. Es solo de lectura: no corrige nada automáticamente.
                </p>
            </div>

            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                    <p className="text-xs text-slate-500">Usuarios revisados</p>
                    <p className="text-xl font-bold text-slate-900">{audit.checkedUsers}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                    <p className="text-xs text-slate-500">Movimientos</p>
                    <p className="text-xl font-bold text-slate-900">{audit.totalTransactions}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                    <p className="text-xs text-slate-500">Saldos descuadrados</p>
                    <p className={`text-xl font-bold ${audit.discrepancies.length ? 'text-red-600' : 'text-emerald-700'}`}>
                        {audit.discrepancies.length}
                    </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                    <p className="text-xs text-slate-500">Conservación global</p>
                    <p className={`text-xl font-bold ${global.balanced ? 'text-emerald-700' : 'text-red-600'}`}>
                        {global.balanced ? '✅ Cuadra' : '⚠️ Descuadre'}
                    </p>
                </div>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-2">
                <h2 className="text-base font-bold text-slate-900">Conservación global de horas</h2>
                <p className="text-sm text-slate-700">
                    Emitidas {fmt(global.emitted)} = en circulación {fmt(global.circulating)} + retenidas{' '}
                    {fmt(global.held)} + Fondo Comunitario {fmt(global.fund)}
                </p>
                <p className="text-xs text-slate-500">
                    Puede cuadrar en total aunque haya saldos individuales descuadrados (por ejemplo, si una persona
                    tiene horas de más y otra de menos). Por eso se revisa también usuario a usuario.
                </p>
            </section>

            <section className="space-y-3">
                <h2 className="text-lg font-bold text-slate-900">Saldos que no coinciden con sus movimientos</h2>

                {allOk || audit.discrepancies.length === 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                        ✓ Todos los saldos coinciden con sus movimientos.
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {audit.discrepancies.map((d) => (
                            <li
                                key={d.userId}
                                className="bg-white rounded-2xl border border-red-200 p-5 shadow-2xs space-y-3"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <Link
                                            href={`/users/${d.userId}`}
                                            className="tap-area text-base font-bold text-slate-900 hover:text-indigo-600"
                                        >
                                            {d.name}
                                        </Link>
                                        <p className="text-xs text-slate-500 break-all">{d.email}</p>
                                    </div>
                                    <span className="text-xs text-slate-500">{d.transactionCount} movimientos</span>
                                </div>

                                {/* Tabla compacta que cabe en móvil: 3 columnas cortas */}
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-xs text-slate-500 text-left">
                                            <th className="font-medium py-1"></th>
                                            <th className="font-medium py-1">Guardado</th>
                                            <th className="font-medium py-1">Según movimientos</th>
                                            <th className="font-medium py-1">Diferencia</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-slate-800">
                                        <tr className="border-t border-slate-100">
                                            <td className="py-1.5 text-xs text-slate-500">Disponible</td>
                                            <td>{fmt(d.storedAvailable)}</td>
                                            <td>{fmt(d.ledgerAvailable)}</td>
                                            <td className="font-semibold text-red-700">{fmtDiff(d.diffAvailable)}</td>
                                        </tr>
                                        <tr className="border-t border-slate-100">
                                            <td className="py-1.5 text-xs text-slate-500">Retenido</td>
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

                <p className="text-xs text-slate-500">
                    Fórmulas: disponible = bono de bienvenida − retenciones + devoluciones + cobros; retenido =
                    retenciones − devoluciones − pagos.
                </p>
            </section>
        </div>
    );
}

export default function AdminAuditPage() {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Auditando...</div>}>
                    <AuditContent />
                </Suspense>
            </main>
        </div>
    );
}
