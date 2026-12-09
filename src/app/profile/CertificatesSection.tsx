'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { Award, Download, ExternalLink } from 'lucide-react';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { formatHours } from '@/lib/format';
import { issueCertificate, type IssueCertificateState } from './certificate-actions';

/**
 * «Pasaporte de competencias» en Mi Perfil (Hito 6.2): resumen de las horas
 * de ayuda, botón para emitir el certificado y certificados ya emitidos.
 */
export interface IssuedCertificate {
    id: string;
    verificationCode: string;
    issuedAt: string;
    totalHoursProvided: number;
}

const dateFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' });

export default function CertificatesSection({
    hoursProvided,
    sessions,
    certificates,
    justIssuedId,
    justIssuedIsNew = true,
}: {
    hoursProvided: number;
    sessions: number;
    certificates: IssuedCertificate[];
    justIssuedId?: string;
    /** false si no había cambios y se vuelve a ofrecer el último */
    justIssuedIsNew?: boolean;
}) {
    const [state, formAction] = useActionState<IssueCertificateState>(issueCertificate, {});
    const eligible = hoursProvided > 0;

    return (
        <section
            id="pasaporte"
            aria-labelledby="pasaporte-title"
            className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-4"
        >
            <div>
                <h2 id="pasaporte-title" className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Award aria-hidden="true" className="size-5 text-indigo-600" />
                    Pasaporte de competencias
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                    Un certificado en PDF con las horas que has dedicado a ayudar, verificable con un código QR. Útil
                    para tu currículum, becas o el reconocimiento de créditos.
                </p>
            </div>

            <p className="text-sm text-slate-800">
                {eligible ? (
                    <>
                        Hasta hoy has ayudado <strong>{formatHours(hoursProvided)}</strong> en{' '}
                        <strong>{sessions === 1 ? '1 sesión' : `${sessions} sesiones`}</strong>.
                    </>
                ) : (
                    'Cuando completes tu primer intercambio o taller ayudando a alguien podrás emitirlo.'
                )}
            </p>

            {state.error && <Alert variant="error">{state.error}</Alert>}

            {eligible && (
                <form action={formAction}>
                    <SubmitButton
                        pendingLabel="Emitiendo…"
                        className="tap inline-flex items-center gap-2 bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-indigo-700 transition cursor-pointer"
                    >
                        <Award aria-hidden="true" className="size-4" />
                        {certificates.length > 0 ? 'Emitir uno actualizado' : 'Emitir mi certificado'}
                    </SubmitButton>
                </form>
            )}

            {certificates.length > 0 && (
                <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900">Certificados emitidos</h3>
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {certificates.map((c) => (
                            <li
                                key={c.id}
                                className={`flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between ${c.id === justIssuedId ? 'bg-indigo-50/60' : ''}`}
                            >
                                <div className="min-w-0">
                                    <p className="font-mono text-sm font-semibold text-slate-900">{c.verificationCode}</p>
                                    <p className="text-xs text-slate-600">
                                        {dateFormat.format(new Date(c.issuedAt))} · {formatHours(c.totalHoursProvided)}
                                        {c.id === justIssuedId && <span role="status" className="font-semibold text-indigo-700">
                                                {justIssuedIsNew ? ' · Recién emitido' : ' · Sin cambios desde este, sigue al día'}
                                            </span>}
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <a
                                        href={`/api/certificates/${c.id}/pdf`}
                                        download
                                        className="tap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                    >
                                        <Download aria-hidden="true" className="size-4" />
                                        PDF
                                    </a>
                                    <Link
                                        href={`/verify/${c.verificationCode}`}
                                        target="_blank"
                                        className="tap inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                    >
                                        <ExternalLink aria-hidden="true" className="size-4" />
                                        Verificación
                                        <span className="sr-only"> (se abre en otra pestaña)</span>
                                    </Link>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
