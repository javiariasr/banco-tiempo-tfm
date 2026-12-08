import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import Navbar from '@/components/Navbar';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import { HELP_REQUEST_CATEGORIES, HELP_REQUEST_HOURS_OPTIONS } from '@/lib/help-requests';
import { createHelpRequest } from '../actions';
import Alert from '@/components/Alert';
import { formatHours } from '@/lib/format';
import SubmitButton from '@/components/SubmitButton';

const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500';

async function FormContent({
    searchParams,
}: {
    searchParams: Promise<{ error?: string }>;
}) {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const [{ error }, dbUser] = await Promise.all([
        searchParams,
        prisma.user.findUnique({
            where: { id: user.id },
            select: { availableHours: true },
        }),
    ]);

    const availableHours = dbUser?.availableHours ?? 0;

    return (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div>
                <Link href="/?tab=requests" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al tablón
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Publicar una petición de ayuda</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Cuenta qué necesitas y cuántas horas ofreces. La comunidad se ofrecerá y tú eliges a quién.
                </p>
            </div>

            <PublishIntentTabs active="request" />

            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900 space-y-1">
                <p>
                    <strong>¿Cuándo se reservan tus horas?</strong> Al publicar no se bloquea nada. Las horas
                    se reservan solo cuando aceptas a un ayudante, y se pagan al confirmar el servicio.
                </p>
                <p>
                    Saldo disponible ahora: <strong>{formatHours(availableHours)}</strong>
                </p>
            </div>

            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            {availableHours < 0.5 ? (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
                    Necesitas al menos 0,5 h disponibles para pedir ayuda. Publica un servicio para ganar horas.
                </div>
            ) : (
                <form action={createHelpRequest} className="space-y-5">
                    <div>
                        <label htmlFor="help-title" className="block text-sm font-medium text-slate-700">¿Qué necesitas?</label>
                        <input
                            id="help-title"
                            name="title"
                            type="text"
                            required
                            minLength={5}
                            maxLength={100}
                            placeholder="Ej. Busco ayuda para preparar el examen de Estadística"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label htmlFor="help-description" className="block text-sm font-medium text-slate-700">Descripción</label>
                        <textarea
                            id="help-description"
                            name="description"
                            required
                            minLength={15}
                            maxLength={1500}
                            rows={5}
                            placeholder="Explica el contexto, el nivel, fechas aproximadas..."
                            className={inputClass}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label htmlFor="help-category" className="block text-sm font-medium text-slate-700">Categoría</label>
                            <select
                                id="help-category" name="category" defaultValue="Académico" className={inputClass}>
                                {HELP_REQUEST_CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="help-hoursoffered" className="block text-sm font-medium text-slate-700">Horas que ofreces</label>
                            <select
                                id="help-hoursoffered" name="hoursOffered" defaultValue="1" className={inputClass}>
                                {HELP_REQUEST_HOURS_OPTIONS.map((h) => (
                                    <option key={h} value={h} disabled={h > availableHours}>
                                        {formatHours(h)}{h > availableHours ? ' (sin saldo)' : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="help-modality" className="block text-sm font-medium text-slate-700">Modalidad</label>
                            <select
                                id="help-modality" name="modality" defaultValue="ONLINE" className={inputClass}>
                                <option value="ONLINE">💻 Online</option>
                                <option value="IN_PERSON">📍 Presencial</option>
                            </select>
                        </div>
                    </div>

                    <div className="pt-2 flex justify-end gap-3">
                        <Link
                            href="/?tab=requests"
                            className="tap px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                            Cancelar
                        </Link>
                        <SubmitButton
                            pendingLabel="Publicando…"
                            className="tap bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
                        >
                            Publicar petición
                        </SubmitButton>
                    </div>
                </form>
            )}
        </div>
    );
}

export default function NewHelpRequestPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string }>;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando formulario...</div>}>
                    <FormContent searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
