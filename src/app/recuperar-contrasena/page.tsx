import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import Logo from '@/components/Logo';
import Footer from '@/components/Footer';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { buttonClass } from '@/components/ui/button';
import { FormSkeleton } from '@/components/Skeletons';
import { RESET_SENT_MESSAGE } from '@/lib/password-reset';
import { requestPasswordReset } from './actions';

export const metadata: Metadata = {
    title: 'Recuperar la contraseña · ChronoShare',
};

const INPUT =
    'w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30';

/** «¿Has olvidado tu contraseña?» (Hito 10): pedir el enlace por correo */
async function ResetRequestContent({ searchParams }: { searchParams: Promise<{ error?: string; enviado?: string }> }) {
    const { error, enviado } = await searchParams;

    return (
        <div className="w-full max-w-md rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-lift space-y-5">
            <div className="space-y-2">
                <h1 className="text-balance text-2xl font-extrabold tracking-tight text-ink">Recuperar la contraseña</h1>
                <p className="text-sm text-slate-700">
                    Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva.
                </p>
            </div>

            {enviado && <Alert variant="success">{RESET_SENT_MESSAGE}</Alert>}
            {error && <Alert variant="error">{error}</Alert>}

            <form action={requestPasswordReset} className="space-y-4">
                <div>
                    <label htmlFor="reset-email" className="block text-sm font-semibold text-slate-800 mb-1">
                        Correo electrónico
                    </label>
                    <input
                        id="reset-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        className={INPUT}
                    />
                </div>
                <SubmitButton pendingLabel="Enviando…" className={buttonClass('primary', 'lg', 'w-full')}>
                    Enviarme el enlace
                </SubmitButton>
            </form>

            <p className="text-sm text-slate-600">
                Si entras con Google, no necesitas contraseña: usa «Continuar con Google» en el acceso.
            </p>
        </div>
    );
}

export default function ResetRequestPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; enviado?: string }>;
}) {
    return (
        <div className="min-h-screen flex flex-col bg-canvas">
            <main id="main" tabIndex={-1} className="flex-1 min-h-svh px-4 py-10 lg:py-16 flex flex-col items-center gap-6">
                <Link href="/" className="tap rounded-2xl">
                    <Logo size="lg" />
                </Link>
                <Suspense fallback={<FormSkeleton label="Cargando…" />}>
                    <ResetRequestContent searchParams={searchParams} />
                </Suspense>
                <Link
                    href="/login"
                    className="tap inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700 transition"
                >
                    <ArrowLeft aria-hidden="true" className="size-4 shrink-0" /> Volver al acceso
                </Link>
            </main>
            <Footer />
        </div>
    );
}
