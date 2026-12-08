import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { DisputeStatus } from '@prisma/client';
import Navbar from '@/components/Navbar';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { resolveDispute } from './actions';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import Alert from '@/components/Alert';
import { formatHours } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';

const DISPUTE_BADGES: Record<DisputeStatus, { label: string; style: string }> = {
    OPEN: { label: 'Abierta', style: 'bg-red-100 text-red-800' },
    RESOLVED_REFUND: { label: 'Reembolso 100 %', style: 'bg-slate-100 text-slate-700' },
    RESOLVED_RELEASE: { label: 'Liberación 100 %', style: 'bg-emerald-100 text-emerald-800' },
    RESOLVED_SPLIT: { label: 'Reparto 50 / 50', style: 'bg-indigo-100 text-indigo-800' },
};

async function AdminDisputesContent({
    searchParams,
}: {
    searchParams: Promise<{ resolved?: string; error?: string }>;
}) {
    await connection();
    await requireAdminUser();
    const { resolved, error } = await searchParams;

    const disputes = await prisma.dispute.findMany({
        include: {
            openedBy: { select: { id: true, name: true, email: true } },
            resolvedBy: { select: { name: true } },
            exchange: {
                include: {
                    ...exchangeOriginSelect,
                    requester: { select: { id: true, name: true, email: true } },
                    provider: { select: { id: true, name: true, email: true } },
                },
            },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    const openDisputes = disputes.filter((d) => d.status === DisputeStatus.OPEN);
    const resolvedDisputes = disputes.filter((d) => d.status !== DisputeStatus.OPEN);
    const frozenHoursTotal = openDisputes.reduce(
        (sum, d) => sum + d.exchange.hoursAmount,
        0
    );

    const dateFormatter = new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Madrid',
    });

    return (
        <div className="max-w-5xl mx-auto space-y-8">
            <AdminNav active="disputes" />

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                        Consola de Administración
                    </span>
                    <h1 className="text-2xl font-bold text-slate-900 mt-1">
                        🛡️ Moderación y Resolución de Disputas
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Revisa las incidencias abiertas y decide qué pasa con las horas reservadas (operación atómica).
                    </p>
                </div>

                <div className="flex gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                        <p className="text-xs text-slate-500">Abiertas</p>
                        <p className="text-xl font-bold text-red-600">{openDisputes.length}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                        <p className="text-xs text-slate-500">Horas congeladas</p>
                        <p className="text-xl font-bold text-amber-700">
                            {formatHours(frozenHoursTotal)}
                        </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                        <p className="text-xs text-slate-500">Resueltas</p>
                        <p className="text-xl font-bold text-emerald-700">
                            {resolvedDisputes.length}
                        </p>
                    </div>
                </div>
            </div>

            {resolved === '1' && (
                <Alert variant="success">
                    ✓ Disputa resuelta atómicamente. Los saldos y notificaciones se han actualizado.
                </Alert>
            )}

            {error && (
                <Alert variant="error">
                    ⚠️ {error}
                </Alert>
            )}

            {/* Disputas abiertas */}
            <section className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">
                    Incidencias pendientes ({openDisputes.length})
                </h2>

                {openDisputes.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                        No hay disputas abiertas en este momento.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {openDisputes.map((dispute) => {
                            const { exchange } = dispute;
                            const halfShare = formatHours(exchange.hoursAmount / 2);
                            return (
                                <div
                                    key={dispute.id}
                                    className="bg-white rounded-2xl border border-red-200 p-6 shadow-2xs space-y-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`text-xs font-semibold px-2.5 py-1 rounded-md ${DISPUTE_BADGES[dispute.status].style}`}
                                                >
                                                    {DISPUTE_BADGES[dispute.status].label}
                                                </span>
                                                <span className="text-xs text-slate-500">
                                                    {dateFormatter.format(dispute.createdAt)}
                                                </span>
                                            </div>
                                            <h3 className="text-lg font-bold text-slate-900 pt-1">
                                                {getExchangeTitle(exchange)}
                                            </h3>
                                            <p className="text-xs text-slate-600">
                                                Solicitante:{' '}
                                                <span className="font-semibold">
                                                    {exchange.requester.name}
                                                </span>{' '}
                                                ({exchange.requester.email}) · Proveedor:{' '}
                                                <span className="font-semibold">
                                                    {exchange.provider.name}
                                                </span>{' '}
                                                ({exchange.provider.email})
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                Abierta por{' '}
                                                <span className="font-semibold text-slate-700">
                                                    {dispute.openedBy.name}
                                                </span>{' '}
                                                · Reservadas:{' '}
                                                <span className="font-bold text-amber-700">
                                                    {formatHours(exchange.hoursAmount)}
                                                </span>
                                            </p>
                                        </div>

                                        <Link
                                            href={`/exchanges/${exchange.id}`}
                                            className="tap text-xs font-semibold bg-slate-100 text-slate-800 px-3 py-2 rounded-lg hover:bg-slate-200 transition"
                                        >
                                            Ver sala y chat →
                                        </Link>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 whitespace-pre-line">
                                        {dispute.reason}
                                    </div>

                                    <form
                                        action={resolveDispute.bind(null, dispute.id)}
                                        className="pt-3 border-t border-slate-100 space-y-3"
                                    >
                                        <div>
                                            <label
                                                htmlFor={`note-${dispute.id}`}
                                                className="block text-xs font-medium text-slate-700 mb-1"
                                            >
                                                Nota de resolución (visible para ambas partes)
                                            </label>
                                            <input
                                                id={`note-${dispute.id}`}
                                                name="resolutionNote"
                                                type="text"
                                                maxLength={1000}
                                                placeholder="Ej: Acuerdo verificado en el chat / Compensación parcial por sesión incompleta..."
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <ConfirmButton
                                                tone="neutral"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_REFUND}
                                                className="text-xs font-semibold px-3.5 py-2 rounded-lg"
                                                question={`¿Devolver las horas reservadas (${formatHours(exchange.hoursAmount)}) a ${exchange.requester.name}? Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, reembolsar"
                                                pendingLabel="Resolviendo…"
                                            >
                                                ↩️ Reembolso 100 % al solicitante ({formatHours(exchange.hoursAmount)})
                                            </ConfirmButton>
                                            <ConfirmButton
                                                tone="primary"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_RELEASE}
                                                className="text-xs font-semibold px-3.5 py-2 rounded-lg"
                                                question={`¿Pagar las horas reservadas (${formatHours(exchange.hoursAmount)}) a ${exchange.provider.name}? Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, liberar"
                                                pendingLabel="Resolviendo…"
                                            >
                                                ✅ Liberar 100 % al proveedor ({formatHours(exchange.hoursAmount)})
                                            </ConfirmButton>
                                            <ConfirmButton
                                                tone="neutral"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_SPLIT}
                                                className="text-xs font-semibold px-3.5 py-2 rounded-lg"
                                                question={`¿Repartir a partes iguales? ${halfShare} para ${exchange.requester.name} y ${halfShare} para ${exchange.provider.name}. Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, repartir"
                                                pendingLabel="Resolviendo…"
                                            >
                                                ⚖️ Reparto 50 / 50 ({halfShare} / {halfShare})
                                            </ConfirmButton>
                                        </div>
                                    </form>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Historial resuelto */}
            {resolvedDisputes.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-lg font-bold text-slate-900">
                        Historial de resoluciones ({resolvedDisputes.length})
                    </h2>
                    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs">
                        {resolvedDisputes.map((dispute) => {
                            const badge = DISPUTE_BADGES[dispute.status];
                            return (
                                <div
                                    key={dispute.id}
                                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`text-xs font-semibold px-2 py-0.5 rounded-md ${badge.style}`}
                                            >
                                                {badge.label}
                                            </span>
                                            <span className="text-sm font-semibold text-slate-900">
                                                {getExchangeTitle(dispute.exchange)}
                                            </span>
                                            <span className="text-xs text-slate-500">
                                                ({formatHours(dispute.exchange.hoursAmount)})
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500">
                                            {dispute.exchange.requester.name} ↔{' '}
                                            {dispute.exchange.provider.name}
                                            {dispute.resolvedBy
                                                ? ` · Resuelta por ${dispute.resolvedBy.name}`
                                                : ''}
                                            {dispute.resolvedAt
                                                ? ` el ${dateFormatter.format(dispute.resolvedAt)}`
                                                : ''}
                                        </p>
                                        {dispute.resolutionNote && (
                                            <p className="text-xs text-slate-600">
                                                Nota: {dispute.resolutionNote}
                                            </p>
                                        )}
                                    </div>

                                    <Link
                                        href={`/exchanges/${dispute.exchangeId}`}
                                        className="tap text-xs font-medium text-indigo-600 hover:underline"
                                    >
                                        Ver intercambio →
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
}

export default function AdminDisputesPage({
    searchParams,
}: {
    searchParams: Promise<{ resolved?: string; error?: string }>;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense
                    fallback={
                        <div className="text-center text-sm text-slate-500">
                            Cargando consola de moderación...
                        </div>
                    }
                >
                    <AdminDisputesContent searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
