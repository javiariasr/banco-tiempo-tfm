import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { BadgeCheck, Info, ShieldCheck, XCircle } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import PageShell from '@/components/PageShell';
import { DetailSkeleton } from '@/components/Skeletons';
import { normalizeVerificationCode, type CategoryLine } from '@/lib/certificates';
import { formatHours, formatRating } from '@/lib/format';

export const metadata: Metadata = {
    title: 'Verificación de certificado · ChronoShare',
    // Contiene datos personales del titular: que no lo indexen los buscadores
    robots: { index: false, follow: false },
};

/**
 * Resultado de la verificación (Hito 6.2). Muestra la instantánea guardada al
 * emitir el certificado: si coincide con el PDF, el PDF es auténtico.
 */
async function VerifyResult({ params }: { params: Promise<{ code: string }> }) {
    await connection();
    const { code: raw } = await params;
    const code = normalizeVerificationCode(decodeURIComponent(raw));

    const certificate = /^CS-\d{4}-[A-Z0-9]{8}$/.test(code)
        ? await prisma.competencyCertificate.findUnique({ where: { verificationCode: code } })
        : null;

    if (!certificate) {
        return (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-red-700">
                    <XCircle aria-hidden="true" className="size-5" />
                    No verificado
                </p>
                <h1 className="text-2xl font-bold text-slate-900">No existe ningún certificado con este código</h1>
                <p className="text-sm text-slate-700">
                    Revisa que esté bien escrito (<span className="font-mono break-all">{code || '—'}</span>). Si es
                    correcto, el certificado no lo ha emitido ChronoShare o se ha retirado porque su titular borró la
                    cuenta.
                </p>
                <Link href="/verify" className="tap inline-block text-sm font-medium text-indigo-700 hover:underline">
                    Probar con otro código
                </Link>
            </section>
        );
    }

    const issued = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(
        certificate.issuedAt
    );
    const lines = certificate.categoryBreakdown as unknown as CategoryLine[];
    const affiliation = [certificate.snapshotUniversity, certificate.snapshotCenter].filter(Boolean).join(' · ');

    return (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <ShieldCheck aria-hidden="true" className="size-5" />
                    Certificado auténtico, emitido por ChronoShare el {issued}
                </p>
                <h1 className="text-2xl font-bold text-slate-900">{certificate.snapshotName}</h1>
                {affiliation && <p className="text-sm text-slate-600">{affiliation}</p>}
                {certificate.isVerifiedStudent && (
                    <p className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <BadgeCheck aria-hidden="true" className="size-3.5" />
                        Campus verificado
                    </p>
                )}
                <p className="font-mono text-xs text-slate-600">{certificate.verificationCode}</p>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    [formatHours(certificate.totalHoursProvided), 'horas de ayuda'],
                    [String(certificate.totalExchangesCount + certificate.totalWorkshopsCount), 'sesiones'],
                    [
                        certificate.ratingCount > 0 ? `${formatRating(certificate.ratingAvg)} / 5` : '—',
                        certificate.ratingCount > 0 ? `valoración (${certificate.ratingCount})` : 'sin valoraciones',
                    ],
                    [String(certificate.inPersonVerifiedCount), 'confirmadas en persona'],
                ].map(([value, label]) => (
                    <div key={label} className="rounded-xl border border-slate-200 p-3">
                        <dt className="text-xs text-slate-600">{label}</dt>
                        <dd className="text-lg font-bold text-indigo-700">{value}</dd>
                    </div>
                ))}
            </dl>

            <div className="space-y-2">
                <h2 className="text-base font-bold text-slate-900">Horas por área</h2>
                <table className="w-full text-sm text-left">
                    <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
                            <th scope="col" className="py-2 font-semibold">Área</th>
                            <th scope="col" className="py-2 font-semibold">Sesiones</th>
                            <th scope="col" className="py-2 font-semibold">Horas</th>
                        </tr>
                    </thead>
                    <tbody>
                        {lines.map((l) => (
                            <tr key={l.category} className="border-b border-slate-100">
                                <td className="py-2">{l.category}</td>
                                <td className="py-2">{l.sessions}</td>
                                <td className="py-2">{formatHours(l.hours)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p className="flex gap-2 text-xs text-slate-600">
                <Info aria-hidden="true" className="size-4 shrink-0" />
                Son los datos guardados al emitir el certificado; si coinciden con el PDF, el PDF es auténtico. Las horas
                proceden del registro contable de la plataforma y solo cuentan intercambios completados y confirmados por
                quien recibió la ayuda.
            </p>
        </section>
    );
}

export default function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
    return (
        <PageShell width="form" allowPendingWelcome>
            <Suspense fallback={<DetailSkeleton label="Comprobando el certificado…" />}>
                <VerifyResult params={params} />
            </Suspense>
        </PageShell>
    );
}
