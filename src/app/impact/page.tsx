import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import {
    CalendarDays,
    CircleCheck,
    Clock,
    GraduationCap,
    HandHelping,
    Handshake,
    HeartHandshake,
    Landmark,
    Presentation,
    TriangleAlert,
    Users,
    type LucideIcon,
} from 'lucide-react';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import StatTile from '@/components/StatTile';
import Chip from '@/components/ui/Chip';
import { buttonClass } from '@/components/ui/button';
import { getImpactStats, MIN_ACTIVE_USERS_FOR_RANKING, type RankingEntry } from '@/lib/impact';
import BadgeMark from '@/components/BadgeMark';
import { BADGE_DEFINITIONS } from '@/lib/badges';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';
import { ListSkeleton } from '@/components/Skeletons';

// Página PÚBLICA: solo muestra cifras agregadas y anónimas, sin datos personales.

const hoursFormatter = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const fmtHours = (h: number) => `${hoursFormatter.format(h)} h`;

/** Barras horizontales de una sola serie, con el valor escrito junto a cada barra. */
function HorizontalBars({
    rows,
    emptyText,
}: {
    rows: { key: string; label: string; value: number; detail: string }[];
    emptyText: string;
}) {
    if (rows.length === 0) {
        return <p className="text-sm text-slate-600 italic">{emptyText}</p>;
    }
    const max = Math.max(...rows.map((r) => r.value), 0.0001);
    return (
        <ul className="space-y-3">
            {rows.map((row) => (
                <li key={row.key} title={`${row.label}: ${row.detail}`}>
                    {/* En móvil, la cifra baja a otra línea para no recortar nombres largos */}
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 text-xs">
                        <span className="text-slate-700 font-medium sm:truncate">{row.label}</span>
                        <span className="text-ink font-semibold sm:shrink-0">{row.detail}</span>
                    </div>
                    <div className="h-2.5 mt-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                            className="h-full rounded-full bg-brand-500"
                            style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}

function RankingCard({ title, icon: Icon, entries }: { title: string; icon: LucideIcon; entries: RankingEntry[] }) {
    return (
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-brand-700" />
                {title}
            </h3>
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
        <div className="space-y-8">
            {/* Cifras principales */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatTile icon={Clock} tone="brand" label="Horas intercambiadas" value={fmtHours(totals.hoursExchanged)} />
                <StatTile icon={Handshake} tone="emerald" label="Intercambios completados" value={String(totals.completedExchanges)} />
                <StatTile
                    icon={Users}
                    tone="violet"
                    label="Personas activas"
                    value={String(totals.activeUsers)}
                    hint={`de ${totals.registeredUsers} registradas`}
                />
                <StatTile
                    icon={HandHelping}
                    tone="amber"
                    label="Peticiones de ayuda resueltas"
                    value={String(totals.resolvedHelpRequests)}
                    hint={`${totals.openHelpRequests} abiertas · ${totals.activeServices} servicios activos`}
                />
            </section>

            {/* Masa de horas y comprobación contable */}
            <section className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-bold tracking-tight text-ink">Masa de horas</h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                            Horas disponibles para gastar, horas reservadas en intercambios en curso y horas
                            del Fondo Comunitario.
                        </p>
                    </div>
                    {money.balanced ? (
                        <Chip tone="emerald" icon={CircleCheck}>Cuentas cuadradas</Chip>
                    ) : (
                        <Chip tone="rose" icon={TriangleAlert}>Descuadre detectado</Chip>
                    )}
                </div>

                <div
                    className="flex h-4 rounded-full overflow-hidden bg-slate-100 gap-[2px]"
                    role="img"
                    aria-label={`En circulación ${fmtHours(money.circulating)}, reservadas ${fmtHours(money.held)}, Fondo Comunitario ${fmtHours(money.fund)}`}
                >
                    <div
                        className="h-full bg-brand-500"
                        style={{ width: `${circulatingPct}%` }}
                        title={`En circulación: ${fmtHours(money.circulating)}`}
                    />
                    {money.held > 0 && (
                        <div
                            className="h-full bg-amber-400"
                            style={{ width: `${pct(money.held)}%` }}
                            title={`Reservadas: ${fmtHours(money.held)}`}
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
                        <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-brand-500" />
                        En circulación: <strong>{fmtHours(money.circulating)}</strong>
                    </p>
                    <p className="flex items-center gap-2 text-slate-700">
                        <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-amber-400" />
                        Reservadas: <strong>{fmtHours(money.held)}</strong>
                    </p>
                    <p className="flex items-center gap-2 text-slate-700">
                        <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-violet-500" />
                        <a href="#fondo-comunitario" className="tap-area hover:underline">
                            Fondo Comunitario: <strong>{fmtHours(money.fund)}</strong>
                        </a>
                    </p>
                    <p className="text-slate-700">
                        Emitidas (bono de bienvenida): <strong>{fmtHours(money.emitted)}</strong>
                    </p>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 rounded-2xl p-4">
                    <strong>Comprobación de conservación:</strong> las únicas horas que entran en el sistema son las
                    del bono de bienvenida; los intercambios solo las mueven de una persona a otra (o al Fondo
                    Comunitario, en los talleres). Por eso siempre debe cumplirse{' '}
                    <em>emitidas = en circulación + reservadas + fondo</em> ({fmtHours(money.emitted)} ={' '}
                    {fmtHours(money.circulating)} + {fmtHours(money.held)} + {fmtHours(money.fund)}).
                </p>
            </section>

            {/* Fondo Comunitario: saldo y explicación */}
            <section id="fondo-comunitario" className="scroll-mt-24 space-y-4">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 max-sm:[&>:first-child]:col-span-2">
                    <StatTile
                        icon={HeartHandshake}
                        tone="violet"
                        label="Saldo del Fondo Comunitario"
                        value={fmtHours(money.fund)}
                        hint="Horas de toda la comunidad, no de una persona."
                    />
                    <StatTile icon={Presentation} tone="brand" label="Talleres celebrados" value={String(totals.workshopsHeld)} />
                    <StatTile
                        icon={CalendarDays}
                    tone="amber"
                    label="Talleres próximos"
                        value={String(totals.upcomingWorkshops)}
                        hint="con plazas para reservar"
                    />
                </div>
                <CommunityFundExplainer id="que-es-el-fondo" />
                <p className="text-sm text-center">
                    <Link href="/?tab=workshops" className={buttonClass('secondary')}>
                        Ver los talleres próximos
                    </Link>
                </p>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-4">
                    <h2 className="text-lg font-bold tracking-tight text-ink">Horas por categoría</h2>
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

                <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-4">
                    <h2 className="text-lg font-bold tracking-tight text-ink">Horas intercambiadas por mes</h2>
                    <div className="flex items-end gap-2 h-40 border-b border-slate-200">
                        {stats.byMonth.map((m) => (
                            <div
                                key={m.label}
                                className="flex-1 h-full flex flex-col justify-end items-center gap-1"
                                title={`${m.label}: ${fmtHours(m.hours)}`}
                            >
                                <span className="text-xs font-semibold text-slate-700">
                                    {m.hours > 0 ? hoursFormatter.format(m.hours) : ''}
                                </span>
                                <div
                                    className="w-full max-w-10 rounded-t-lg bg-brand-500"
                                    style={{ height: `${(m.hours / maxMonth) * 80}%` }}
                                />
                            </div>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        {stats.byMonth.map((m) => (
                            <span key={m.label} className="flex-1 text-center text-xs text-slate-600">
                                {m.label}
                            </span>
                        ))}
                    </div>
                </div>
            </section>

            <section className="space-y-3">
                <div>
                    <h2 className="text-lg font-bold tracking-tight text-ink">Ranking de actividad</h2>
                    <p className="text-xs text-slate-600">
                        Horas de los intercambios completados en los que participa alguien de cada universidad o centro.
                        Por privacidad, solo aparecen los que tienen al menos {MIN_ACTIVE_USERS_FOR_RANKING} personas
                        activas.
                    </p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <RankingCard icon={GraduationCap} title="Universidades" entries={stats.universities} />
                    <RankingCard icon={Landmark} title="Centros y facultades" entries={stats.centers} />
                </div>
            </section>

            {/* Explicación pública de las insignias */}
            <section id="insignias" className="scroll-mt-24 rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-5">
                <div>
                    <h2 className="text-lg font-bold tracking-tight text-ink">Cómo conseguir las insignias</h2>
                    <p className="text-sm text-slate-600 mt-1">
                        Las insignias son <strong>verificables</strong>: no las concede nadie a mano ni se guardan en
                        ningún sitio. Se calculan automáticamente a partir de tus intercambios completados y de las
                        reseñas que recibes, así que aparecen solas en cuanto cumples la regla y cualquiera puede
                        comprobar en tu perfil las cifras que las sustentan.
                    </p>
                </div>
                <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {BADGE_DEFINITIONS.map((badge) => (
                        <li key={badge.key} className="rounded-2xl border border-line bg-slate-50 p-4 space-y-2">
                            <p className="flex items-center gap-2">
                                <BadgeMark badge={badge.key} size="lg" />
                                <span className="text-sm font-bold text-ink">{badge.name}</span>
                            </p>
                            <p className="text-sm text-slate-700">{badge.rule}</p>
                            <p className="text-xs text-slate-600">Premia: {badge.rewards}</p>
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-slate-600">
                    Puedes ver tu progreso hacia cada insignia en{' '}
                    <Link href="/profile" className="text-brand-700 underline">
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
        <PageShell width="list" className="space-y-6 sm:space-y-8">
            <PageHero
                title="Impacto de la comunidad"
                description="Cifras globales y anónimas de todo lo que la comunidad se ha ayudado. Se calculan en tiempo real a partir del libro de transacciones."
                showDescription
            />
            <Suspense fallback={<ListSkeleton label="Calculando el impacto…" withTitle={false} />}>
                <ImpactContent />
            </Suspense>
        </PageShell>
    );
}
