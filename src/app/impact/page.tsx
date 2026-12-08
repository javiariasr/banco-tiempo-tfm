import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import Navbar from '@/components/Navbar';
import { getImpactStats, MIN_ACTIVE_USERS_FOR_RANKING, type RankingEntry } from '@/lib/impact';
import { BADGE_DEFINITIONS } from '@/lib/badges';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';

// Página PÚBLICA: solo muestra cifras agregadas y anónimas, sin datos personales.

const hoursFormatter = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const fmtHours = (h: number) => `${hoursFormatter.format(h)} h`;

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{value}</p>
            {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
        </div>
    );
}

/** Barras horizontales de una sola serie, con el valor escrito junto a cada barra. */
function HorizontalBars({
    rows,
    emptyText,
}: {
    rows: { key: string; label: string; value: number; detail: string }[];
    emptyText: string;
}) {
    if (rows.length === 0) {
        return <p className="text-sm text-slate-500 italic">{emptyText}</p>;
    }
    const max = Math.max(...rows.map((r) => r.value), 0.0001);
    return (
        <ul className="space-y-3">
            {rows.map((row) => (
                <li key={row.key} title={`${row.label}: ${row.detail}`} className="group">
                    {/* En móvil, la cifra baja a otra línea para no recortar nombres largos */}
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 text-xs">
                        <span className="text-slate-700 font-medium sm:truncate">{row.label}</span>
                        <span className="text-slate-900 font-semibold sm:shrink-0">{row.detail}</span>
                    </div>
                    <div className="h-2.5 mt-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                            className="h-full rounded-r-[4px] bg-indigo-500 group-hover:bg-indigo-600 transition"
                            style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}

function RankingCard({ title, entries }: { title: string; entries: RankingEntry[] }) {
    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <HorizontalBars
                rows={entries.map((e, i) => ({
                    key: e.id,
                    label: `${i + 1}. ${e.name}`,
                    value: e.hours,
                    detail: `${fmtHours(e.hours)} · ${e.exchanges} interc. · ${e.activeUsers} personas`,
                }))}
                emptyText={`Aún no hay ninguna con al menos ${MIN_ACTIVE_USERS_FOR_RANKING} personas activas.`}
            />
        </div>
    );
}

async function ImpactContent() {
    await connection();
    const stats = await getImpactStats();
    const { totals, money } = stats;

    const totalMass = money.circulating + money.held + money.fund;
    const pct = (h: number) => (totalMass > 0 ? (h / totalMass) * 100 : 0);
    const circulatingPct = totalMass > 0 ? pct(money.circulating) : 100;
    const maxMonth = Math.max(...stats.byMonth.map((m) => m.hours), 0.0001);

    return (
        <div className="max-w-6xl mx-auto space-y-8">
            <section className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-6 sm:p-8 text-white">
                <h1 className="text-2xl sm:text-3xl font-bold">📊 Impacto de la comunidad</h1>
                <p className="text-indigo-100 mt-2 max-w-2xl text-sm sm:text-base">
                    Cifras globales y anónimas de todo lo que la comunidad de ChronoShare se ha ayudado. Se
                    calculan en tiempo real a partir del libro de transacciones.
                </p>
            </section>

            {/* Cifras principales */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatTile label="Horas intercambiadas" value={fmtHours(totals.hoursExchanged)} />
                <StatTile label="Intercambios completados" value={String(totals.completedExchanges)} />
                <StatTile
                    label="Personas activas"
                    value={String(totals.activeUsers)}
                    hint={`de ${totals.registeredUsers} registradas`}
                />
                <StatTile
                    label="Peticiones de ayuda resueltas"
                    value={String(totals.resolvedHelpRequests)}
                    hint={`${totals.openHelpRequests} abiertas · ${totals.activeServices} servicios activos`}
                />
            </section>

            {/* Masa de horas y comprobación contable */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">Masa de horas</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Horas disponibles para gastar, horas retenidas en Escrow por intercambios en curso y horas
                            del Fondo Comunitario.
                        </p>
                    </div>
                    <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md ${money.balanced
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-red-50 text-red-800 border border-red-200'
                            }`}
                    >
                        {money.balanced ? '✅ Cuentas cuadradas' : '⚠️ Descuadre detectado'}
                    </span>
                </div>

                <div
                    className="flex h-4 rounded-full overflow-hidden bg-slate-100 gap-[2px]"
                    role="img"
                    aria-label={`En circulación ${fmtHours(money.circulating)}, retenidas ${fmtHours(money.held)}, Fondo Comunitario ${fmtHours(money.fund)}`}
                >
                    <div
                        className="h-full bg-indigo-500"
                        style={{ width: `${circulatingPct}%` }}
                        title={`En circulación: ${fmtHours(money.circulating)}`}
                    />
                    {money.held > 0 && (
                        <div
                            className="h-full bg-amber-400"
                            style={{ width: `${pct(money.held)}%` }}
                            title={`Retenidas en Escrow: ${fmtHours(money.held)}`}
                        />
                    )}
                    {money.fund > 0 && (
                        <div
                            className="h-full bg-violet-500"
                            style={{ width: `${pct(money.fund)}%` }}
                            title={`Fondo Comunitario: ${fmtHours(money.fund)}`}
                        />
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                    <p className="flex items-center gap-2 text-slate-700">
                        <span className="w-3 h-3 rounded-sm bg-indigo-500" />
                        En circulación: <strong>{fmtHours(money.circulating)}</strong>
                    </p>
                    <p className="flex items-center gap-2 text-slate-700">
                        <span className="w-3 h-3 rounded-sm bg-amber-400" />
                        Retenidas (Escrow): <strong>{fmtHours(money.held)}</strong>
                    </p>
                    <p className="flex items-center gap-2 text-slate-700">
                        <span className="w-3 h-3 rounded-sm bg-violet-500" />
                        <a href="#fondo-comunitario" className="tap-area hover:underline">
                            Fondo Comunitario: <strong>{fmtHours(money.fund)}</strong>
                        </a>
                    </p>
                    <p className="text-slate-700">
                        Emitidas (bono de bienvenida): <strong>{fmtHours(money.emitted)}</strong>
                    </p>
                </div>

                <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3">
                    <strong>Comprobación de conservación:</strong> las únicas horas que entran en el sistema son las
                    del bono de bienvenida; los intercambios solo las mueven de una persona a otra (o al Fondo
                    Comunitario, en los talleres). Por eso siempre debe cumplirse{' '}
                    <em>emitidas = en circulación + retenidas + fondo</em> ({fmtHours(money.emitted)} ={' '}
                    {fmtHours(money.circulating)} + {fmtHours(money.held)} + {fmtHours(money.fund)}).
                </p>
            </section>

            {/* Fondo Comunitario: saldo y explicación */}
            <section id="fondo-comunitario" className="scroll-mt-24 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white rounded-2xl border border-violet-200 p-5 shadow-2xs">
                        <p className="text-xs font-semibold text-violet-700 uppercase tracking-wider">
                            💜 Saldo del Fondo Comunitario
                        </p>
                        <p className="text-3xl font-bold text-violet-700 mt-1">{fmtHours(money.fund)}</p>
                        <p className="text-xs text-slate-500 mt-1">Horas de toda la comunidad, no de una persona.</p>
                    </div>
                    <StatTile label="Talleres celebrados" value={String(totals.workshopsHeld)} />
                    <StatTile
                        label="Talleres próximos"
                        value={String(totals.upcomingWorkshops)}
                        hint="con plazas para reservar"
                    />
                </div>
                <CommunityFundExplainer id="que-es-el-fondo" />
                <p className="text-sm text-center">
                    <Link href="/?tab=workshops" className="text-indigo-600 font-medium hover:underline">
                        Ver los talleres próximos →
                    </Link>
                </p>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                    <h2 className="text-base font-bold text-slate-900">Horas por categoría</h2>
                    <HorizontalBars
                        rows={stats.byCategory.map((c) => ({
                            key: c.category,
                            label: c.category,
                            value: c.hours,
                            detail: `${fmtHours(c.hours)} · ${c.exchanges} interc.`,
                        }))}
                        emptyText="Todavía no hay intercambios completados."
                    />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                    <h2 className="text-base font-bold text-slate-900">Horas intercambiadas por mes</h2>
                    <div className="flex items-end gap-2 h-40 border-b border-slate-200">
                        {stats.byMonth.map((m) => (
                            <div
                                key={m.label}
                                className="flex-1 h-full flex flex-col justify-end items-center gap-1 group"
                                title={`${m.label}: ${fmtHours(m.hours)}`}
                            >
                                <span className="text-xs font-semibold text-slate-700">
                                    {m.hours > 0 ? hoursFormatter.format(m.hours) : ''}
                                </span>
                                <div
                                    className="w-full max-w-10 rounded-t-[4px] bg-indigo-500 group-hover:bg-indigo-600 transition"
                                    style={{ height: `${(m.hours / maxMonth) * 80}%` }}
                                />
                            </div>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        {stats.byMonth.map((m) => (
                            <span key={m.label} className="flex-1 text-center text-xs text-slate-500">
                                {m.label}
                            </span>
                        ))}
                    </div>
                </div>
            </section>

            <section className="space-y-3">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">Ranking de actividad</h2>
                    <p className="text-xs text-slate-500">
                        Horas de los intercambios completados en los que participa alguien de cada universidad o centro.
                        Por privacidad, solo aparecen los que tienen al menos {MIN_ACTIVE_USERS_FOR_RANKING} personas
                        activas.
                    </p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <RankingCard title="🎓 Universidades" entries={stats.universities} />
                    <RankingCard title="🏛️ Centros y facultades" entries={stats.centers} />
                </div>
            </section>

            {/* Explicación pública de las insignias */}
            <section id="insignias" className="scroll-mt-24 bg-white rounded-2xl border border-amber-200 p-6 sm:p-8 shadow-2xs space-y-5">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">🏅 Cómo conseguir las insignias</h2>
                    <p className="text-sm text-slate-600 mt-1">
                        Las insignias son <strong>verificables</strong>: no las concede nadie a mano ni se guardan en
                        ningún sitio. Se calculan automáticamente a partir de tus intercambios completados y de las
                        reseñas que recibes, así que aparecen solas en cuanto cumples la regla y cualquiera puede
                        comprobar en tu perfil las cifras que las sustentan.
                    </p>
                </div>
                <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {BADGE_DEFINITIONS.map((badge) => (
                        <li key={badge.key} className="rounded-xl bg-amber-50/60 border border-amber-200 p-4 space-y-2">
                            <p className="flex items-center gap-2">
                                <span className="text-2xl">{badge.emoji}</span>
                                <span className="text-sm font-bold text-slate-900">{badge.name}</span>
                            </p>
                            <p className="text-sm text-slate-700">{badge.rule}</p>
                            <p className="text-xs text-slate-500">Premia: {badge.rewards}</p>
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-slate-500">
                    Puedes ver tu progreso hacia cada insignia en{' '}
                    <Link href="/profile" className="text-indigo-600 hover:underline">
                        tu perfil
                    </Link>
                    .
                </p>
            </section>
        </div>
    );
}

export default function ImpactPage() {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Calculando impacto...</div>}>
                    <ImpactContent />
                </Suspense>
            </main>
        </div>
    );
}
