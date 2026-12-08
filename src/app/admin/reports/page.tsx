import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { HelpRequestStatus, ReportStatus, ServiceStatus } from '@prisma/client';
import Navbar from '@/components/Navbar';
import AdminNav from '@/components/AdminNav';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { REPORT_NOTE_MAX, REPORT_REASON_LABELS, REPORT_STATUS_BADGES } from '@/lib/reports';
import { resolveReport } from './actions';
import Alert from '@/components/Alert';
import ConfirmButton from '@/components/ConfirmButton';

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
        <div className="max-w-5xl mx-auto space-y-8">
            <AdminNav active="reports" />

            <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Consola de Administración
                </span>
                <h1 className="text-2xl font-bold text-slate-900 mt-1">⚑ Denuncias de contenido</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Servicios y peticiones denunciados por la comunidad. Retirar contenido nunca lo borra: el servicio
                    queda bloqueado o la petición cerrada.
                </p>
            </div>

            {resolved === '1' && (
                <Alert variant="success">
                    ✓ Denuncia resuelta. Se ha notificado a las personas implicadas.
                </Alert>
            )}
            {error && (
                <Alert variant="error">
                    ⚠️ {error}
                </Alert>
            )}

            <section className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Pendientes ({openReports.length})</h2>

                {openReports.length === 0 ? (
                    <div className="p-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-500">
                        No hay denuncias pendientes. 🎉
                    </div>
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
                                    className="scroll-mt-24 bg-white rounded-2xl border border-red-200 p-5 sm:p-6 shadow-2xs space-y-4"
                                >
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <span className="font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700">
                                            {content.kind}
                                        </span>
                                        <span className="font-semibold px-2.5 py-1 rounded-md bg-red-100 text-red-800">
                                            {REPORT_REASON_LABELS[report.reason]}
                                        </span>
                                        {content.stateLabel && (
                                            <span className="font-semibold px-2.5 py-1 rounded-md bg-amber-100 text-amber-800">
                                                {content.stateLabel}
                                            </span>
                                        )}
                                        <span className="text-slate-500">{dateFormatter.format(report.createdAt)}</span>
                                    </div>

                                    <div>
                                        <Link href={content.href} className="text-lg font-bold text-slate-900 hover:text-indigo-600">
                                            {content.title}
                                        </Link>
                                        <p className="text-sm text-slate-600 line-clamp-3 mt-1">{content.description}</p>
                                        <p className="text-xs text-slate-500 mt-2">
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
                                        <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3 whitespace-pre-line">
                                            «{report.details}»
                                        </p>
                                    )}

                                    <form action={resolveReport.bind(null, report.id)} className="space-y-3 pt-3 border-t border-slate-100">
                                        <label className="block text-xs font-medium text-slate-600">
                                            Nota para las personas implicadas (opcional)
                                            <textarea
                                                name="note"
                                                rows={2}
                                                maxLength={REPORT_NOTE_MAX}
                                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <ConfirmButton
                                                tone="neutral"
                                                name="decision"
                                                value="dismiss"
                                                className="flex-1 py-2.5 rounded-lg text-sm font-semibold"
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
                                                className="flex-1 py-2.5 rounded-lg text-sm font-semibold"
                                                question={`¿Retirar «${content.title}»? Dejará de estar publicado y avisaremos a su autor. No se puede deshacer.`}
                                                confirmLabel="Sí, retirar"
                                                pendingLabel="Retirando…"
                                            >
                                                🚫 Retirar contenido
                                            </ConfirmButton>
                                        </div>
                                        {!content.canRemove && content.stateLabel === 'Con intercambio en marcha' && (
                                            <p className="text-xs text-amber-700">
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
                <h2 className="text-lg font-bold text-slate-900">Historial ({closedReports.length})</h2>
                {closedReports.length === 0 ? (
                    <p className="text-sm text-slate-500 italic">Todavía no se ha resuelto ninguna denuncia.</p>
                ) : (
                    <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                        {closedReports.map((report) => {
                            const badge = REPORT_STATUS_BADGES[report.status];
                            const title = report.service?.title ?? report.helpRequest?.title ?? 'Contenido eliminado';
                            return (
                                <li key={report.id} className="p-4 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${badge.style}`}>
                                            {badge.label}
                                        </span>
                                        <span className="text-sm font-semibold text-slate-900">{title}</span>
                                    </div>
                                    <p className="text-xs text-slate-500">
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
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando denuncias...</div>}>
                    <AdminReportsContent searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
