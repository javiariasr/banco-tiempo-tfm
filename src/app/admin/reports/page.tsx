import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { Ban, CircleCheck, Flag } from 'lucide-react';
import { HelpRequestStatus, ReportStatus, ServiceStatus } from '@prisma/client';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import Chip from '@/components/ui/Chip';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { REPORT_NOTE_MAX, REPORT_REASON_LABELS, REPORT_STATUS_BADGES } from '@/lib/reports';
import { resolveReport } from './actions';
import Alert from '@/components/Alert';
import ConfirmButton from '@/components/ConfirmButton';
import { ListSkeleton } from '@/components/Skeletons';

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
});

async function AdminReportsContent({
    searchParams,
}: {
    searchParams: Promise<{ resolved?: string; error?: string }>;
}) {
    await connection();
    await requireAdminUser();
    const { resolved, error } = await searchParams;

    const reports = await prisma.report.findMany({
        include: {
            reporter: { select: { id: true, name: true } },
            resolvedBy: { select: { name: true } },
            service: {
                select: {
                    id: true,
                    title: true,
                    description: true,
                    status: true,
                    provider: { select: { id: true, name: true } },
                },
            },
            helpRequest: {
                select: {
                    id: true,
                    title: true,
                    description: true,
                    status: true,
                    requester: { select: { id: true, name: true } },
                },
            },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        take: 100,
    });

    const openReports = reports.filter((r) => r.status === ReportStatus.OPEN);
    const closedReports = reports.filter((r) => r.status !== ReportStatus.OPEN);

    return (
        <div className="space-y-6">
            <AdminNav active="reports" />

            {resolved === '1' && (
                <Alert variant="success">
                    Denuncia resuelta. Se ha notificado a las personas implicadas.
                </Alert>
            )}
            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            <section className="space-y-4">
                <h2 className="text-lg font-bold tracking-tight text-ink">Pendientes ({openReports.length})</h2>

                {openReports.length === 0 ? (
                    <p className="flex items-center gap-2 rounded-3xl border border-line bg-white p-5 text-sm text-slate-600 shadow-card">
                        <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-emerald-700" />
                        No hay denuncias pendientes.
                    </p>
                ) : (
                    <ul className="space-y-4">
                        {openReports.map((report) => {
                            const content = report.service
                                ? {
                                    kind: 'Servicio',
                                    title: report.service.title,
                                    description: report.service.description,
                                    href: `/services/${report.service.id}`,
                                    author: report.service.provider,
                                    stateLabel: report.service.status === ServiceStatus.BLOCKED ? 'Ya retirado' : null,
                                    canRemove: report.service.status !== ServiceStatus.BLOCKED,
                                }
                                : report.helpRequest
                                    ? {
                                        kind: 'Petición «Busco ayuda»',
                                        title: report.helpRequest.title,
                                        description: report.helpRequest.description,
                                        href: `/help-requests/${report.helpRequest.id}`,
                                        author: report.helpRequest.requester,
                                        stateLabel:
                                            report.helpRequest.status === HelpRequestStatus.MATCHED
                                                ? 'Con intercambio en marcha'
                                                : report.helpRequest.status === HelpRequestStatus.CLOSED
                                                    ? 'Ya cerrada'
                                                    : null,
                                        canRemove: report.helpRequest.status !== HelpRequestStatus.MATCHED,
                                    }
                                    : null;
                            if (!content) return null;

                            return (
                                <li
                                    key={report.id}
                                    id={report.id}
                                    className="scroll-mt-24 rounded-3xl border border-red-200 bg-white p-5 sm:p-8 shadow-card space-y-4"
                                >
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <Chip>
                                            {content.kind}
                                        </Chip>
                                        <Chip tone="rose" icon={Flag}>
                                            {REPORT_REASON_LABELS[report.reason]}
                                        </Chip>
                                        {content.stateLabel && (
                                            <Chip tone="amber">
                                                {content.stateLabel}
                                            </Chip>
                                        )}
                                        <span className="text-slate-600">{dateFormatter.format(report.createdAt)}</span>
                                    </div>

                                    <div>
                                        <Link href={content.href} className="text-lg font-bold tracking-tight text-ink hover:text-brand-700">
                                            {content.title}
                                        </Link>
                                        <p className="text-sm text-slate-600 line-clamp-3 mt-1">{content.description}</p>
                                        <p className="text-xs text-slate-600 mt-2">
                                            Autor:{' '}
                                            <Link href={`/users/${content.author.id}`} className="font-semibold hover:underline">
                                                {content.author.name}
                                            </Link>
                                            {' · '}Denunciado por{' '}
                                            <Link href={`/users/${report.reporter.id}`} className="font-semibold hover:underline">
                                                {report.reporter.name}
                                            </Link>
                                        </p>
                                    </div>

                                    {report.details && (
                                        <p className="text-sm text-slate-700 bg-slate-50 rounded-2xl p-4 whitespace-pre-line">
                                            «{report.details}»
                                        </p>
                                    )}

                                    <form action={resolveReport.bind(null, report.id)} className="space-y-3 pt-3 border-t border-slate-100">
                                        <label className="block text-sm font-semibold text-slate-800">
                                            Nota para las personas implicadas (opcional)
                                            <textarea
                                                name="note"
                                                rows={2}
                                                maxLength={REPORT_NOTE_MAX}
                                                className="mt-1 w-full font-normal rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                                            />
                                        </label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <ConfirmButton
                                                tone="neutral"
                                                name="decision"
                                                value="dismiss"
                                                className="inline-flex flex-1 items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
                                                question="¿Desestimar la denuncia? El contenido sigue publicado y avisaremos a quien denunció."
                                                confirmLabel="Sí, desestimar"
                                                pendingLabel="Resolviendo…"
                                            >
                                                Desestimar
                                            </ConfirmButton>
                                            <ConfirmButton
                                                name="decision"
                                                value="remove"
                                                disabled={!content.canRemove}
                                                className="inline-flex flex-1 items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
                                                question={`¿Retirar «${content.title}»? Dejará de estar publicado y avisaremos a su autor. No se puede deshacer.`}
                                                confirmLabel="Sí, retirar"
                                                pendingLabel="Retirando…"
                                            >
                                                <Ban aria-hidden="true" className="size-4 shrink-0" /> Retirar contenido
                                            </ConfirmButton>
                                        </div>
                                        {!content.canRemove && content.stateLabel === 'Con intercambio en marcha' && (
                                            <p className="text-xs text-amber-800">
                                                No se puede retirar con un intercambio en marcha; si hay un problema entre
                                                las partes, debe gestionarse como disputa.
                                            </p>
                                        )}
                                    </form>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            <section className="space-y-3">
                <h2 className="text-lg font-bold tracking-tight text-ink">Historial ({closedReports.length})</h2>
                {closedReports.length === 0 ? (
                    <p className="text-sm text-slate-600 italic">Todavía no se ha resuelto ninguna denuncia.</p>
                ) : (
                    <ul className="rounded-3xl border border-line bg-white shadow-card divide-y divide-slate-100">
                        {closedReports.map((report) => {
                            const badge = REPORT_STATUS_BADGES[report.status];
                            const title = report.service?.title ?? report.helpRequest?.title ?? 'Contenido eliminado';
                            return (
                                <li key={report.id} className="p-4 sm:px-6 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.style}`}>
                                            {badge.label}
                                        </span>
                                        <span className="text-sm font-semibold text-ink">{title}</span>
                                    </div>
                                    <p className="text-xs text-slate-600">
                                        {REPORT_REASON_LABELS[report.reason]}
                                        {report.resolvedBy ? ` · Resuelta por ${report.resolvedBy.name}` : ''}
                                        {report.resolvedAt ? ` · ${dateFormatter.format(report.resolvedAt)}` : ''}
                                    </p>
                                    {report.resolutionNote && (
                                        <p className="text-xs text-slate-600 italic">«{report.resolutionNote}»</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}

export default function AdminReportsPage({
    searchParams,
}: {
    searchParams: Promise<{ resolved?: string; error?: string }>;
}) {
    return (
        <PageShell width="list" className="space-y-6">
            <PageHero
                title="Denuncias de contenido"
                description="Servicios y peticiones denunciados por la comunidad. Retirar contenido nunca lo borra: el servicio queda bloqueado o la petición, cerrada."
            />
            <Suspense fallback={<ListSkeleton label="Cargando las denuncias…" withTitle={false} />}>
                <AdminReportsContent searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}
