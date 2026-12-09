'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Download, Trash2 } from 'lucide-react';
import Alert from '@/components/Alert';
import ConfirmButton from '@/components/ConfirmButton';
import { formatHours } from '@/lib/format';
import { DELETION_CONFIRM_WORD as CONFIRM_WORD } from '@/lib/privacy';
import { deleteMyAccount, type DeleteAccountState } from './privacy-actions';

/**
 * «Tus datos y privacidad» en Mi Perfil (Hito 6.4): descargar los datos
 * (acceso y portabilidad) y borrar la cuenta (supresión).
 *
 * El borrado es la acción más grave de la aplicación, así que lleva tres
 * frenos: está plegado, hay que escribir BORRAR y se confirma en dos pasos
 * (Nielsen n.º 5, Prevención de errores). Si hay algo en curso, en lugar del
 * formulario se explica qué hay que cerrar antes.
 */
export default function PrivacySection({
    availableHours,
    activeExchanges,
    upcomingWorkshops,
    isAdmin,
}: {
    availableHours: number;
    activeExchanges: number;
    upcomingWorkshops: number;
    isAdmin: boolean;
}) {
    const [state, formAction] = useActionState<DeleteAccountState, FormData>(deleteMyAccount, {});
    const [typed, setTyped] = useState('');
    const blocked = isAdmin || activeExchanges > 0 || upcomingWorkshops > 0;
    const ready = typed.trim().toUpperCase() === CONFIRM_WORD;

    return (
        <section
            id="privacidad"
            aria-labelledby="privacidad-title"
            className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5"
        >
            <div>
                <h2 id="privacidad-title" className="text-lg font-bold text-slate-900">
                    Tus datos y privacidad
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                    Consulta qué hacemos con tus datos en la <Link href="/privacy" className="text-indigo-700 underline">Política de Privacidad</Link>.
                </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-700">
                    Descarga en un archivo todo lo que ChronoShare guarda sobre ti: perfil, anuncios, intercambios,
                    mensajes, reseñas y movimientos de horas.
                </p>
                <a
                    href="/api/profile/export"
                    download
                    className="tap shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                    <Download aria-hidden="true" className="size-4" />
                    Descargar mis datos
                </a>
            </div>

            <details className="group rounded-xl border border-red-200">
                <summary className="tap-area cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 px-4 text-sm font-semibold text-red-700">
                    <span className="inline-flex items-center gap-2">
                        <Trash2 aria-hidden="true" className="size-4" />
                        Borrar mi cuenta
                    </span>
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-5 shrink-0 transition-transform group-open:rotate-180">
                        <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
                    </svg>
                </summary>

                <div className="px-4 pb-4 pt-1 space-y-4 text-sm text-slate-700">
                    <div className="space-y-2">
                        <p>
                            <strong className="text-slate-900">Se eliminan</strong> tu nombre, tu correo, tu biografía, tu
                            universidad o comunidad, tus notificaciones y el texto de tus mensajes. Tus anuncios dejan de
                            verse y no podrás volver a entrar.
                        </p>
                        <p>
                            <strong className="text-slate-900">Se conservan sin tu nombre</strong> los movimientos de horas y
                            los intercambios, porque forman la contabilidad común, y las reseñas que escribiste, que aparecerán
                            como de «Usuario eliminado».
                        </p>
                        {availableHours > 0 && (
                            <p>
                                Las <strong className="text-slate-900">{formatHours(availableHours)}</strong> que te quedan se
                                perderán: las horas no se pueden recuperar ni traspasar.
                            </p>
                        )}
                    </div>

                    {blocked ? (
                        <Alert variant="info">
                            {isAdmin ? (
                                <p>Las cuentas de administración no se pueden borrar desde aquí.</p>
                            ) : (
                                <>
                                    <p className="font-semibold text-slate-900">Antes de borrar la cuenta tienes que cerrar:</p>
                                    <ul className="mt-1.5 list-disc pl-5 space-y-1">
                                        {activeExchanges > 0 && (
                                            <li>
                                                {activeExchanges === 1
                                                    ? '1 intercambio en curso'
                                                    : `${activeExchanges} intercambios en curso`}{' '}
                                                (pendiente, aceptado o en disputa).{' '}
                                                <Link href="/exchanges" className="text-indigo-700 underline">
                                                    Ver mis intercambios
                                                </Link>
                                            </li>
                                        )}
                                        {upcomingWorkshops > 0 && (
                                            <li>
                                                {upcomingWorkshops === 1
                                                    ? '1 taller programado'
                                                    : `${upcomingWorkshops} talleres programados`}{' '}
                                                que organizas: cancélalo desde su ficha.
                                            </li>
                                        )}
                                    </ul>
                                </>
                            )}
                        </Alert>
                    ) : (
                        <form action={formAction} className="space-y-3">
                            {state.error && <Alert variant="error">{state.error}</Alert>}
                            <div>
                                <label htmlFor="delete-confirmation" className="block text-sm font-medium text-slate-800 mb-1">
                                    Para confirmar, escribe <strong>{CONFIRM_WORD}</strong>
                                </label>
                                <input
                                    id="delete-confirmation"
                                    name="confirmation"
                                    type="text"
                                    autoComplete="off"
                                    autoCapitalize="characters"
                                    spellCheck={false}
                                    value={typed}
                                    onChange={(e) => setTyped(e.target.value)}
                                    className="w-full sm:max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                                />
                            </div>
                            <ConfirmButton
                                tone="danger"
                                disabled={!ready}
                                className="px-4 py-2 rounded-lg text-sm font-semibold"
                                question="Se borrarán tus datos personales y no podrás volver a entrar. Esto no se puede deshacer."
                                confirmLabel="Sí, borrar mi cuenta"
                                pendingLabel="Borrando tu cuenta…"
                            >
                                Borrar mi cuenta
                            </ConfirmButton>
                        </form>
                    )}
                </div>
            </details>
        </section>
    );
}
