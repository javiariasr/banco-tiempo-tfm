import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { getLandingStats } from '@/lib/impact';
import { formatHours } from '@/lib/format';
import HoursExplainer from '@/components/HoursExplainer';
import HoursRing from '@/components/HoursRing';
import { CheckCircle2, GraduationCap, Handshake, Lock, PenLine, ShieldCheck, Star } from 'lucide-react';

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
        icon: PenLine,
        title: 'Publica o pide',
        text: 'Ofrece lo que sabes hacer (clases, idiomas, informática, una mano en casa…) o publica lo que necesitas.',
    },
    {
        icon: Handshake,
        title: 'Intercambia',
        text: 'Al solicitar un servicio, sus horas quedan reservadas en tu saldo. Acordáis día y hora por el chat.',
    },
    {
        icon: CheckCircle2,
        title: 'Confirma y cobra',
        text: 'Cuando la sesión se ha hecho, quien la recibió lo confirma y las horas pasan a quien la dio.',
    },
];

const TRUST = [
    { icon: Lock, title: 'Horas protegidas', text: 'Solo se pagan al confirmar. Si se cancela, vuelven a ti.' },
    { icon: Star, title: 'Reseñas reales', text: 'Solo puede valorar quien ha completado un intercambio.' },
    { icon: ShieldCheck, title: 'Moderación', text: 'Denuncias e incidencias revisadas por el equipo.' },
    { icon: GraduationCap, title: 'Universidades oficiales', text: 'Centros del registro oficial del Ministerio (RUCT).' },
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
                        <span className="block text-xl font-extrabold text-brand-700">{f.value}</span>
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
            <section className="hero-surface grid items-center gap-10 rounded-3xl p-6 text-white sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:p-12">
                <div>
                <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider">
                    Banco de tiempo universitario
                </p>
                <h1 className="mt-2 text-balance text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl">
                    Enseña lo que sabes. Aprende lo que necesitas.
                </h1>
                <p className="mt-3 max-w-xl text-pretty text-base leading-relaxed sm:text-lg">
                    Aquí no se paga con dinero, sino con tiempo: <strong>una hora de ayuda vale una hora</strong>,
                    sean clases de cálculo, conversación en inglés o arreglar una bici.
                </p>
                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    <Link
                        href="/login?mode=signup"
                        className="tap inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-base font-bold text-brand-700 shadow-sm hover:bg-brand-50 transition"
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
                <p className="mt-3 text-sm">
                    ¿Ya tienes cuenta?{' '}
                    <Link href="/login" className="tap-area font-semibold text-white underline underline-offset-2">
                        Entra aquí
                    </Link>
                </p>
                </div>

                {/* El saldo con el que se empieza, como se ve después en la portada */}
                <div className="mx-auto hidden w-full max-w-sm rounded-3xl bg-white p-6 text-ink shadow-lift lg:block">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Tu monedero al empezar</p>
                    <div className="mt-4 flex items-center gap-5">
                        <HoursRing share={1} value="5 h" caption="de regalo" />
                        <p className="text-sm leading-relaxed text-slate-700">
                            Empiezas con <strong>5 horas</strong> para pedir ayuda desde el primer día. Cuando ayudas tú, ganas más.
                        </p>
                    </div>
                </div>
            </section>

            {/* Cómo funciona */}
            <section aria-labelledby="como-funciona" className="space-y-3">
                <h2 id="como-funciona" className="text-lg font-bold text-slate-900">
                    Cómo funciona
                </h2>
                <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {STEPS.map((step, i) => (
                        <li key={step.title} className="bg-white rounded-2xl border border-line p-5 shadow-card">
                            <p className="flex items-center gap-2 text-base font-bold text-slate-900">
                                <span
                                    aria-hidden="true"
                                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"
                                >
                                    <step.icon className="size-5" />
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
                <div className="lg:col-span-3 bg-white rounded-2xl border border-line p-5 shadow-card">
                    <h2 id="confianza" className="text-lg font-bold text-slate-900">
                        Por qué puedes confiar
                    </h2>
                    <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                        {TRUST.map((item) => (
                            <li key={item.title} className="flex gap-2.5">
                                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                    <item.icon className="size-4.5" />
                                </span>
                                <span className="text-sm text-slate-600">
                                    <strong className="block text-slate-900">{item.title}</strong>
                                    {item.text}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="lg:col-span-2 bg-white rounded-2xl border border-line p-5 shadow-card">
                    <h2 className="text-lg font-bold text-slate-900">La comunidad, en cifras</h2>
                    <Suspense fallback={<FiguresSkeleton />}>
                        <LiveFigures />
                    </Suspense>
                    <Link href="/impact" className="tap mt-3 inline-flex text-sm font-semibold text-brand-700 hover:underline">
                        Ver el impacto completo →
                    </Link>
                </div>
            </section>
        </div>
    );
}
