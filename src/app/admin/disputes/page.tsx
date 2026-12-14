import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { CircleAlert, CircleCheck, Lock, Scale, Undo2 } from 'lucide-react';
import { DisputeStatus } from '@prisma/client';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import StatTile from '@/components/StatTile';
import { buttonClass } from '@/components/ui/button';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { resolveDispute } from './actions';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import Alert from '@/components/Alert';
import { formatHours } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import { ListSkeleton } from '@/components/Skeletons';

const DISPUTE_BADGES: Record<DisputeStatus, { label: string; style: string }> = {
    OPEN: { label: 'Abierta', style: 'bg-red-100 text-red-800' },
    RESOLVED_REFUND: { label: 'Reembolso 100 %', style: 'bg-slate-100 text-slate-700' },
    RESOLVED_RELEASE: { label: 'Liberación 100 %', style: 'bg-emerald-100 text-emerald-800' },
    RESOLVED_SPLIT: { label: 'Reparto 50 / 50', style: 'bg-brand-100 text-brand-800' },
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
        <div className="space-y-6">
            <AdminNav active="disputes" />

            <section aria-label="Resumen de las disputas" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <StatTile icon={CircleAlert} tone="rose" label="Abiertas" value={openDisputes.length} />
                <StatTile icon={Lock} tone="amber" label="Horas reservadas en disputa" value={formatHours(frozenHoursTotal)} />
                <StatTile icon={CircleCheck} tone="emerald" label="Resueltas" value={resolvedDisputes.length} />
            </section>

            {resolved === '1' && (
                <Alert variant="success">
                    Disputa resuelta. Los saldos y notificaciones se han actualizado.
                </Alert>
            )}

            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            {/* Disputas abiertas */}
            <section className="space-y-4">
                <h2 className="text-lg font-bold tracking-tight text-ink">
                    Incidencias pendientes ({openDisputes.length})
                </h2>

                {openDisputes.length === 0 ? (
                    <div className="rounded-3xl border border-line bg-white p-8 text-center text-sm text-slate-600 shadow-card">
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
                                    className="rounded-3xl border border-red-200 bg-white p-5 sm:p-8 shadow-card space-y-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={`text-xs font-semibold px-2.5 py-1 rounded-full ${DISPUTE_BADGES[dispute.status].style}`}
                                                >
                                                    {DISPUTE_BADGES[dispute.status].label}
                                                </span>
                                                <span className="text-xs text-slate-600">
                                                    {dateFormatter.format(dispute.createdAt)}
                                                </span>
                                            </div>
                                            <h3 className="text-lg font-bold tracking-tight text-ink pt-1">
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
                                            <p className="text-xs text-slate-600">
                                                Abierta por{' '}
                                                <span className="font-semibold text-slate-700">
                                                    {dispute.openedBy.name}
                                                </span>{' '}
                                                · Reservadas:{' '}
                                                <span className="font-bold text-amber-800">
                                                    {formatHours(exchange.hoursAmount)}
                                                </span>
                                            </p>
                                        </div>

                                        <Link
                                            href={`/exchanges/${exchange.id}`}
                                            className={buttonClass('secondary')}
                                        >
                                            Ver sala y chat
                                        </Link>
                                    </div>

                                    <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-line">
                                        {dispute.reason}
                                    </div>

                                    <form
                                        action={resolveDispute.bind(null, dispute.id)}
                                        className="pt-3 border-t border-slate-100 space-y-3"
                                    >
                                        <div>
                                            <label
                                                htmlFor={`note-${dispute.id}`}
                                                className="block text-sm font-semibold text-slate-800 mb-1"
                                            >
                                                Nota de resolución (visible para ambas partes)
                                            </label>
                                            <input
                                                id={`note-${dispute.id}`}
                                                name="resolutionNote"
                                                type="text"
                                                maxLength={1000}
                                                placeholder="Ej: Acuerdo verificado en el chat / Compensación parcial por sesión incompleta..."
                                                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                                            />
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <ConfirmButton
                                                tone="neutral"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_REFUND}
                                                className="inline-flex items-center justify-center gap-2 max-sm:w-full text-sm font-semibold px-4 py-2.5 rounded-xl"
                                                question={`¿Devolver las horas reservadas (${formatHours(exchange.hoursAmount)}) a ${exchange.requester.name}? Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, reembolsar"
                                                pendingLabel="Resolviendo…"
                                            >
                                                <Undo2 aria-hidden="true" className="size-4 shrink-0" /> Reembolso 100 % al solicitante ({formatHours(exchange.hoursAmount)})
                                            </ConfirmButton>
                                            <ConfirmButton
                                                tone="primary"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_RELEASE}
                                                className="inline-flex items-center justify-center gap-2 max-sm:w-full text-sm font-semibold px-4 py-2.5 rounded-xl"
                                                question={`¿Pagar las horas reservadas (${formatHours(exchange.hoursAmount)}) a ${exchange.provider.name}? Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, liberar"
                                                pendingLabel="Resolviendo…"
                                            >
                                                <CircleCheck aria-hidden="true" className="size-4 shrink-0" /> Liberar 100 % al proveedor ({formatHours(exchange.hoursAmount)})
                                            </ConfirmButton>
                                            <ConfirmButton
                                                tone="neutral"
                                                name="resolution"
                                                value={DisputeStatus.RESOLVED_SPLIT}
                                                className="inline-flex items-center justify-center gap-2 max-sm:w-full text-sm font-semibold px-4 py-2.5 rounded-xl"
                                                question={`¿Repartir a partes iguales? ${halfShare} para ${exchange.requester.name} y ${halfShare} para ${exchange.provider.name}. Se cierra la disputa y no se puede deshacer.`}
                                                confirmLabel="Sí, repartir"
                                                pendingLabel="Resolviendo…"
                                            >
                                                <Scale aria-hidden="true" className="size-4 shrink-0" /> Reparto 50 / 50 ({halfShare} / {halfShare})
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
                    <h2 className="text-lg font-bold tracking-tight text-ink">
                        Historial de resoluciones ({resolvedDisputes.length})
                    </h2>
                    <div className="rounded-3xl border border-line bg-white divide-y divide-slate-100 shadow-card">
                        {resolvedDisputes.map((dispute) => {
                            const badge = DISPUTE_BADGES[dispute.status];
                            return (
                                <div
                                    key={dispute.id}
                                    className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3"
                                >
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.style}`}
                                            >
                                                {badge.label}
                                            </span>
                                            <span className="text-sm font-semibold text-ink">
                                                {getExchangeTitle(dispute.exchange)}
                                            </span>
                                            <span className="text-xs text-slate-600">
                                                ({formatHours(dispute.exchange.hoursAmount)})
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600">
                                            {dispute.exchange.requester.name} y{' '}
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
                                        className="tap text-sm font-medium text-brand-700 hover:underline"
                                    >
                                        Ver intercambio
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
        <PageShell width="list" className="space-y-6">
            <PageHero
                title="Disputas"
                description="Revisa las incidencias abiertas y decide qué pasa con las horas reservadas: se devuelven, se pagan o se reparten."
            />
            <Suspense
                fallback={<ListSkeleton label="Cargando la consola de moderación…" withTitle={false} />}
            >
                <AdminDisputesContent searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}
