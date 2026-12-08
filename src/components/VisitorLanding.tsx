import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { getLandingStats } from '@/lib/impact';
import { formatHours } from '@/lib/format';
import HoursExplainer from '@/components/HoursExplainer';

/**
 * Portada para visitantes (Hito 5, M-01): qué es ChronoShare, cómo funciona,
 * por qué es de fiar y cifras reales de la comunidad.
 *
 * No lee cookies ni la sesión: así forma parte del HTML estático y se pinta al
 * instante (LCP). Solo las cifras en vivo llegan después, en su Suspense.
 * src/proxy.ts la sirve en «/» a quien no tiene sesión.
 *
 * Nielsen n.º 2 (Relación con el mundo real: «banco de tiempo» no es un
 * concepto conocido) y n.º 10 (Ayuda). Es la primera pantalla que ve el tribunal.
 */
const STEPS = [
    {
        icon: '✍️',
        title: 'Publica o pide',
        text: 'Ofrece lo que sabes hacer (clases, idiomas, informática, una mano en casa…) o publica lo que necesitas.',
    },
    {
        icon: '🤝',
        title: 'Intercambia',
        text: 'Al solicitar un servicio, sus horas quedan reservadas en tu saldo. Acordáis día y hora por el chat.',
    },
    {
        icon: '✅',
        title: 'Confirma y cobra',
        text: 'Cuando la sesión se ha hecho, quien la recibió lo confirma y las horas pasan a quien la dio.',
    },
];

const TRUST = [
    { icon: '🔒', title: 'Horas protegidas', text: 'Solo se pagan al confirmar. Si se cancela, vuelven a ti.' },
    { icon: '⭐', title: 'Reseñas reales', text: 'Solo puede valorar quien ha completado un intercambio.' },
    { icon: '🛡️', title: 'Moderación', text: 'Denuncias e incidencias revisadas por el equipo.' },
    { icon: '🎓', title: 'Universidades oficiales', text: 'Centros del registro oficial del Ministerio (RUCT).' },
];

/** Cifras en vivo: llegan después, sin retrasar el resto de la portada */
async function LiveFigures() {
    await connection(); // cifras en vivo: nunca prerenderizadas en el build
    const stats = await getLandingStats();
    const figures = [
        { value: formatHours(stats.hoursExchanged), label: 'intercambiadas' },
        { value: String(stats.completedExchanges), label: 'intercambios completados' },
        { value: String(stats.registeredUsers), label: 'personas en la comunidad' },
        { value: String(stats.universities), label: stats.universities === 1 ? 'universidad' : 'universidades' },
    ];
    return (
        <dl className="mt-3 grid grid-cols-2 gap-3">
            {figures.map((f) => (
                <div key={f.label} className="rounded-xl bg-slate-50 p-3">
                    <dt className="sr-only">{f.label}</dt>
                    <dd>
                        <span className="block text-xl font-extrabold text-indigo-700">{f.value}</span>
                        <span className="block text-xs text-slate-600">{f.label}</span>
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function FiguresSkeleton() {
    return (
        <div className="mt-3 grid grid-cols-2 gap-3" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-[4.25rem] rounded-xl bg-slate-100 animate-pulse" />
            ))}
        </div>
    );
}

export default function VisitorLanding() {
    return (
        <div className="space-y-6">
            {/* Propuesta de valor */}
            <section className="bg-gradient-to-br from-indigo-600 to-violet-600 rounded-2xl p-6 sm:p-10 text-white">
                <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-indigo-100">
                    Banco de tiempo universitario
                </p>
                <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-tight max-w-2xl">
                    Enseña lo que sabes. Aprende lo que necesitas.
                </h1>
                <p className="mt-3 max-w-2xl text-base sm:text-lg text-indigo-50">
                    Aquí no se paga con dinero, sino con tiempo: <strong className="text-white">una hora de ayuda vale una hora</strong>,
                    sean clases de cálculo, conversación en inglés o arreglar una bici.
                </p>
                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    <Link
                        href="/login?mode=signup"
                        className="tap inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-base font-bold text-indigo-700 shadow-sm hover:bg-indigo-50 transition"
                    >
                        Crear cuenta y recibir 5 h de regalo
                    </Link>
                    <a
                        href="#catalogo"
                        className="tap inline-flex items-center justify-center rounded-xl border border-white/60 px-5 py-3 text-base font-semibold text-white hover:bg-white/10 transition"
                    >
                        Explorar servicios ↓
                    </a>
                </div>
                <p className="mt-3 text-sm text-indigo-100">
                    ¿Ya tienes cuenta?{' '}
                    <Link href="/login" className="tap-area font-semibold text-white underline underline-offset-2">
                        Entra aquí
                    </Link>
                </p>
            </section>

            {/* Cómo funciona */}
            <section aria-labelledby="como-funciona" className="space-y-3">
                <h2 id="como-funciona" className="text-lg font-bold text-slate-900">
                    Cómo funciona
                </h2>
                <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {STEPS.map((step, i) => (
                        <li key={step.title} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                            <p className="flex items-center gap-2 text-base font-bold text-slate-900">
                                <span
                                    aria-hidden="true"
                                    className="size-8 shrink-0 rounded-full bg-indigo-50 flex items-center justify-center"
                                >
                                    {step.icon}
                                </span>
                                <span>
                                    {i + 1}. {step.title}
                                </span>
                            </p>
                            <p className="mt-2 text-sm text-slate-600">{step.text}</p>
                        </li>
                    ))}
                </ol>
                <p className="text-sm text-slate-600">
                    Al crear la cuenta recibes 5 h para empezar. <HoursExplainer id="home" label="¿Cómo funcionan las horas?" />
                </p>
            </section>

            {/* Confianza y cifras en vivo */}
            <section aria-labelledby="confianza" className="grid grid-cols-1 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                    <h2 id="confianza" className="text-lg font-bold text-slate-900">
                        Por qué puedes confiar
                    </h2>
                    <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                        {TRUST.map((item) => (
                            <li key={item.title} className="flex gap-2.5">
                                <span aria-hidden="true" className="text-lg leading-6">
                                    {item.icon}
                                </span>
                                <span className="text-sm text-slate-600">
                                    <strong className="block text-slate-900">{item.title}</strong>
                                    {item.text}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                    <h2 className="text-lg font-bold text-slate-900">La comunidad, en cifras</h2>
                    <Suspense fallback={<FiguresSkeleton />}>
                        <LiveFigures />
                    </Suspense>
                    <Link href="/impact" className="tap mt-3 inline-flex text-sm font-semibold text-indigo-700 hover:underline">
                        Ver el impacto completo →
                    </Link>
                </div>
            </section>
        </div>
    );
}
