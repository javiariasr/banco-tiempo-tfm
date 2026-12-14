import { Suspense } from 'react';
import Link from 'next/link';
import Logo from '@/components/Logo';
import Footer from '@/components/Footer';
import { connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import LoginForm from './LoginForm';
import { FormSkeleton } from '@/components/Skeletons';

/**
 * Avisos informativos tras una acción (Hito 6.4). Solo textos fijos por clave:
 * la URL no puede inyectar un mensaje arbitrario con aspecto oficial.
 */
const LOGIN_NOTICES: Record<string, string> = {
    'cuenta-borrada': 'Tu cuenta se ha borrado y tus datos personales se han eliminado. Gracias por haber formado parte de ChronoShare.',
    'registro-cancelado': 'No se ha creado ninguna cuenta y no hemos guardado tus datos.',
};

async function LoginContent({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; mode?: string; notice?: string; next?: string }>;
}) {
    await connection();
    const { error, mode, notice, next } = await searchParams;

    const universities = await prisma.university.findMany({
        select: {
            id: true,
            name: true,
            acronym: true,
        },
        orderBy: { name: 'asc' },
    });

    return (
        <LoginForm
            universities={universities}
            initialMode={mode === 'signup' ? 'signup' : 'login'}
            errorMessage={error}
            noticeMessage={notice ? LOGIN_NOTICES[notice] : undefined}
            next={next}
            clearRememberedEmail={notice === 'cuenta-borrada'}
        />
    );
}

export default function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; mode?: string; notice?: string; next?: string }>;
}) {
    return (
        <div className="min-h-screen flex flex-col bg-canvas">
            <main id="main" tabIndex={-1} className="flex-1 min-h-svh px-4 py-10 lg:py-16">
                <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
                    {/* Propuesta de valor: qué se obtiene al entrar (Hito 5, L-01) */}
                    <div className="space-y-5 text-center lg:text-left">
                        <Link href="/" className="tap text-2xl font-extrabold text-brand-600 tracking-tight">
                            <Logo size="lg" />
                        </Link>
                        <p className="text-lg lg:text-2xl font-bold text-slate-900 lg:leading-snug">
                            Enseña lo que sabes y aprende lo que necesitas, pagando con tiempo.
                        </p>
                        <ul className="hidden lg:block space-y-3 text-slate-700">
                            <li className="flex gap-3">
                                <span aria-hidden="true">🎁</span>
                                <span>
                                    <strong>5 h de regalo</strong> al crear la cuenta, para tu primer intercambio.
                                </span>
                            </li>
                            <li className="flex gap-3">
                                <span aria-hidden="true">🔒</span>
                                <span>
                                    <strong>Horas protegidas:</strong> solo se pagan cuando confirmas que el servicio se ha hecho.
                                </span>
                            </li>
                            <li className="flex gap-3">
                                <span aria-hidden="true">🎓</span>
                                <span>
                                    <strong>Comunidad universitaria y vecinal:</strong> filtra por tu universidad o tu campus.
                                </span>
                            </li>
                        </ul>
                    </div>

                    <div className="flex flex-col items-center">
                        <Suspense fallback={<FormSkeleton label="Cargando el acceso…" />}>
                            <LoginContent searchParams={searchParams} />
                        </Suspense>

                        <Link href="/" className="tap mt-6 text-sm font-medium text-slate-600 hover:text-brand-600 transition">
                            ← Volver al marketplace
                        </Link>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}