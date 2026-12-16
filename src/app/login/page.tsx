import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft, Gift, GraduationCap, ShieldCheck } from 'lucide-react';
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
    'contrasena-cambiada': 'Contraseña cambiada. Ya puedes entrar con la nueva.',
};

const BENEFITS = [
    { icon: Gift, title: '5 h de regalo', text: 'Al crear la cuenta, para tu primer intercambio.' },
    { icon: ShieldCheck, title: 'Horas protegidas', text: 'Solo se pagan cuando confirmas que el servicio se ha hecho.' },
    { icon: GraduationCap, title: 'Comunidad universitaria y vecinal', text: 'Filtra por tu universidad o tu campus.' },
];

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
            <main id="main" tabIndex={-1} className="flex-1 min-h-svh px-4 py-6 sm:py-10 lg:py-16">
                <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-center lg:items-start">
                    {/* Propuesta de valor: qué se obtiene al entrar (Hito 5, L-01). En móvil,
                        solo la marca y la frase, para que el formulario se vea sin bajar */}
                    <section className="hero-surface rounded-3xl p-5 text-center text-white sm:p-8 lg:p-12 lg:text-left">
                        <Link href="/" className="tap inline-flex rounded-2xl bg-white px-4 py-2">
                            <Logo />
                        </Link>
                        <p className="mt-4 text-balance text-xl font-extrabold leading-tight tracking-tight sm:text-3xl lg:mt-8 lg:text-4xl lg:leading-[1.15]">
                            Enseña lo que sabes y aprende lo que necesitas, pagando con tiempo.
                        </p>
                        <ul className="mt-8 hidden space-y-4 lg:block">
                            {BENEFITS.map(({ icon: Icon, title, text }) => (
                                <li key={title} className="flex gap-3">
                                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink/25 ring-1 ring-white/30">
                                        <Icon className="size-5" />
                                    </span>
                                    <span>
                                        <strong className="block">{title}</strong>
                                        {text}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <div className="flex flex-col items-center">
                        <Suspense fallback={<FormSkeleton label="Cargando el acceso…" />}>
                            <LoginContent searchParams={searchParams} />
                        </Suspense>

                        <Link href="/" className="tap mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700 transition">
                            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" /> Volver al catálogo
                        </Link>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}