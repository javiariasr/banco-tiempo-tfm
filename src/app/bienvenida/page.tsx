import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import Footer from '@/components/Footer';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import PrivacyConsent from '@/components/PrivacyConsent';
import { FormSkeleton } from '@/components/Skeletons';
import { acceptWelcome, declineWelcome } from './actions';

export const metadata: Metadata = {
    title: 'Bienvenida · ChronoShare',
};

/**
 * Bienvenida del primer acceso con Google (Hito 6.4): consentimiento explícito
 * antes de crear la cuenta. Sin barra de navegación: todavía no hay cuenta.
 */
async function WelcomeContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    await connection();
    const { error } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) redirect('/login');

    const existing = await prisma.user.findUnique({ where: { id: authUser.id }, select: { id: true } });
    if (existing) redirect('/');

    const fullName: string =
        authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || '';
    const firstName = fullName.split(' ')[0];

    return (
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
            <div className="space-y-2">
                <h1 className="text-xl font-bold text-slate-900">
                    Te damos la bienvenida{firstName ? `, ${firstName}` : ''}
                </h1>
                <p className="text-sm text-slate-700">
                    Vas a crear tu cuenta de ChronoShare con <strong className="break-all">{authUser.email}</strong>.
                    Recibirás <strong>5 h de regalo</strong> para tu primer intercambio.
                </p>
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            <form action={acceptWelcome} className="space-y-4">
                <PrivacyConsent id="welcome-privacy" />
                <SubmitButton
                    pendingLabel="Creando tu cuenta…"
                    className="tap w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                >
                    Crear mi cuenta y recibir 5 h
                </SubmitButton>
            </form>

            <form action={declineWelcome} className="text-center">
                <SubmitButton
                    pendingLabel="Cancelando…"
                    className="tap text-sm font-medium text-slate-600 underline hover:text-slate-900 cursor-pointer"
                >
                    No quiero crear la cuenta
                </SubmitButton>
            </form>
        </div>
    );
}

export default function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <main id="main" tabIndex={-1} className="flex-1 min-h-svh px-4 py-10 lg:py-16 flex flex-col items-center gap-6">
                <p className="text-2xl font-extrabold text-indigo-600 tracking-tight">⏳ ChronoShare</p>
                <Suspense fallback={<FormSkeleton label="Cargando…" />}>
                    <WelcomeContent searchParams={searchParams} />
                </Suspense>
            </main>
            <Footer />
        </div>
    );
}
