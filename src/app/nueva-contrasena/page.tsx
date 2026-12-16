import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import Logo from '@/components/Logo';
import Footer from '@/components/Footer';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import PasswordInput from '@/components/PasswordInput';
import { buttonClass } from '@/components/ui/button';
import { FormSkeleton } from '@/components/Skeletons';
import { createClient } from '@/utils/supabase/server';
import { PASSWORD_MIN_LENGTH } from '@/lib/password-reset';
import { updatePassword } from './actions';

export const metadata: Metadata = {
    title: 'Contraseña nueva · ChronoShare',
};

const INPUT =
    'w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30';

/** Elegir la contraseña nueva (Hito 10). Se llega desde el enlace del correo. */
async function NewPasswordContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    await connection();
    const { error } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/recuperar-contrasena');

    return (
        <div className="w-full max-w-md rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-lift space-y-5">
            <div className="space-y-2">
                <h1 className="text-balance text-2xl font-extrabold tracking-tight text-ink">Elige una contraseña nueva</h1>
                <p className="text-sm text-slate-700">
                    Para <strong className="break-all">{user.email}</strong>. Después tendrás que entrar con ella, también
                    en tus otros dispositivos.
                </p>
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            <form action={updatePassword} className="space-y-4">
                {/* Para que el gestor de contraseñas sepa a qué cuenta pertenece */}
                <input type="hidden" name="username" autoComplete="username" value={user.email ?? ''} readOnly />
                <div>
                    <label htmlFor="new-password" className="block text-sm font-semibold text-slate-800 mb-1">
                        Contraseña nueva
                    </label>
                    <PasswordInput
                        id="new-password"
                        name="password"
                        required
                        minLength={PASSWORD_MIN_LENGTH}
                        autoComplete="new-password"
                        aria-describedby="new-password-hint"
                        className={INPUT}
                    />
                    <p id="new-password-hint" className="mt-1 text-xs text-slate-600">
                        Al menos {PASSWORD_MIN_LENGTH} caracteres.
                    </p>
                </div>
                <div>
                    <label htmlFor="new-password-confirmation" className="block text-sm font-semibold text-slate-800 mb-1">
                        Repite la contraseña
                    </label>
                    <PasswordInput
                        id="new-password-confirmation"
                        name="confirmation"
                        required
                        minLength={PASSWORD_MIN_LENGTH}
                        autoComplete="new-password"
                        className={INPUT}
                    />
                </div>
                <SubmitButton pendingLabel="Guardando…" className={buttonClass('primary', 'lg', 'w-full')}>
                    Guardar la contraseña
                </SubmitButton>
            </form>
        </div>
    );
}

export default function NewPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    return (
        <div className="min-h-screen flex flex-col bg-canvas">
            <main id="main" tabIndex={-1} className="flex-1 min-h-svh px-4 py-10 lg:py-16 flex flex-col items-center gap-6">
                <Logo size="lg" />
                <Suspense fallback={<FormSkeleton label="Cargando…" />}>
                    <NewPasswordContent searchParams={searchParams} />
                </Suspense>
            </main>
            <Footer />
        </div>
    );
}
