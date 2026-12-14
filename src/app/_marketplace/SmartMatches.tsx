import Link from 'next/link';
import { connection } from 'next/server';
import { ArrowRight, ChevronDown, Repeat, Target } from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import { getSmartMatches } from '@/lib/matching';
import type { ChainStep, Recommendation, RecommendationReason } from '@/lib/matching-core';
import { formatHours } from '@/lib/format';

/**
 * «Recomendado para ti» y «Cadena de intercambio detectada» en la portada
 * (Hito 7.4). Solo con sesión y solo si hay algo que mostrar. Comparte
 * Suspense con el catálogo para no desplazarlo al llegar (Hito 8).
 */
export default async function SmartMatches() {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    let matches;
    try {
        matches = await getSmartMatches(user.id);
    } catch (err) {
        // Es un extra: si falla, la portada sigue sin él
        console.error('Error calculando recomendaciones:', err);
        return null;
    }
    const { recommendations, chain, names } = matches;
    if (recommendations.length === 0 && !chain) return null;

    return (
        <div className="space-y-4">
            {chain && <ChainSection steps={chain.steps} names={names} userId={user.id} />}
            {recommendations.length > 0 && <RecommendedSection items={recommendations} names={names} />}
        </div>
    );
}

/* ------------------------------------------------------------------ */

function Section({
    icon,
    title,
    subtitle,
    tone,
    children,
}: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    tone: 'brand' | 'emerald';
    children: React.ReactNode;
}) {
    const toneClass =
        tone === 'emerald' ? 'border-emerald-200 bg-emerald-50/50' : 'border-line bg-white';
    return (
        <details open className={`group rounded-3xl border shadow-card ${toneClass}`}>
            <summary className="tap flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <div className="flex items-start gap-3 min-w-0">
                    <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${
                            tone === 'emerald' ? 'bg-emerald-600' : 'bg-brand-600'
                        }`}
                    >
                        {icon}
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-base font-bold tracking-tight text-ink">{title}</h2>
                        <span className="block text-sm text-slate-600">{subtitle}</span>
                    </div>
                </div>
                <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-5 pb-5">{children}</div>
        </details>
    );
}

/* ------------------------------------------------------------------ */
/* Recomendado para ti                                                 */
/* ------------------------------------------------------------------ */

function reasonLabel(reason: RecommendationReason, category: string): string {
    switch (reason) {
        case 'center':
            return 'De tu centro';
        case 'university':
            return 'De tu universidad';
        case 'searched':
            return `Buscas ${category}`;
        case 'canHelp':
            return 'Puedes ayudar';
        case 'availableToday':
            return 'Disponible hoy';
    }
}

function RecommendedSection({ items, names }: { items: Recommendation[]; names: Record<string, string> }) {
    return (
        <Section
            icon={<Target className="size-4" />}
            title="Recomendado para ti"
            subtitle="Según tu campus, lo que sueles buscar y lo que sabes hacer."
            tone="brand"
        >
            {/* En el móvil, carrusel horizontal para no empujar el catálogo hacia abajo */}
            <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
                {items.map((rec) => {
                    const isService = rec.kind === 'service';
                    const ownerId = isService ? rec.item.providerId : rec.item.requesterId;
                    const href = isService ? `/services/${rec.item.id}` : `/help-requests/${rec.item.id}`;
                    return (
                        <li
                            key={`${rec.kind}-${rec.item.id}`}
                            className="relative flex w-64 shrink-0 snap-start flex-col gap-2 rounded-2xl border border-line bg-white p-4 transition hover:border-brand-200 hover:shadow-lift lg:w-auto"
                        >
                            <p className="flex items-center justify-between gap-2 text-xs">
                                <span
                                    className={`rounded-full px-2 py-0.5 font-semibold ${
                                        isService ? 'bg-ink text-white' : 'bg-rose-100 text-rose-800'
                                    }`}
                                >
                                    {isService ? 'Servicio' : 'Pide ayuda'}
                                </span>
                                <span className="font-semibold text-slate-600">
                                    {isService
                                        ? formatHours(rec.item.hoursCost)
                                        : `Ofrece ${formatHours(rec.kind === 'request' ? rec.item.hoursOffered : 0)}`}
                                </span>
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 line-clamp-2">
                                {/* El enlace cubre toda la tarjeta */}
                                <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl hover:text-brand-700">
                                    {rec.item.title}
                                </Link>
                            </h3>
                            <p className="text-xs text-slate-600 truncate">{names[ownerId] ?? ''}</p>
                            <ul className="mt-auto flex flex-wrap gap-1.5" aria-label="Por qué te lo recomendamos">
                                {rec.reasons.map((r) => (
                                    <li
                                        key={r}
                                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                            r === 'availableToday'
                                                ? 'bg-amber-100 text-amber-900'
                                                : r === 'canHelp'
                                                  ? 'bg-emerald-100 text-emerald-800'
                                                  : 'bg-brand-50 text-brand-800'
                                        }`}
                                    >
                                        {reasonLabel(r, rec.item.category)}
                                    </li>
                                ))}
                            </ul>
                        </li>
                    );
                })}
            </ul>
        </Section>
    );
}

/* ------------------------------------------------------------------ */
/* Cadena de intercambio                                               */
/* ------------------------------------------------------------------ */

function ChainSection({
    steps,
    names,
    userId,
}: {
    steps: ChainStep[];
    names: Record<string, string>;
    userId: string;
}) {
    const who = (id: string, capital = false) => (id === userId ? (capital ? 'Tú' : 'ti') : (names[id] ?? 'Alguien'));
    const others = steps.map((s) => s.helpedId).filter((id) => id !== userId);

    return (
        <Section
            icon={<Repeat className="size-4" />}
            title="Cadena de intercambio detectada (3 personas)"
            subtitle={`Tú, ${others.map((id) => names[id]).join(' y ')} podéis ayudaros en círculo.`}
            tone="emerald"
        >
            {/* En horizontal también en el móvil, para no empujar el catálogo hacia abajo */}
            <ol className="-mx-5 flex snap-x snap-mandatory scroll-px-5 items-stretch gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-[1fr_1fr_1fr] lg:overflow-visible lg:px-0">
                {steps.map((step, i) => {
                    const helperIsMe = step.helperId === userId;
                    const helpedIsMe = step.helpedId === userId;
                    return (
                        <li key={i} className="flex w-72 shrink-0 snap-start items-center gap-2 lg:w-auto">
                            <div className="flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-emerald-200 bg-white p-4">
                                <p className="text-sm text-slate-800">
                                    <span className="font-semibold">{who(step.helperId, true)}</span>{' '}
                                    {helperIsMe ? 'puedes ayudar a' : helpedIsMe ? 'puede ayudarte' : 'puede ayudar a'}{' '}
                                    {!helpedIsMe && <span className="font-semibold">{who(step.helpedId)}</span>}{' '}
                                    con{' '}
                                    <Link href={`/help-requests/${step.request.id}`} className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                                        {helpedIsMe ? 'tu solicitud' : step.request.title}
                                    </Link>
                                    {helpedIsMe && <> «{step.request.title}»</>}
                                </p>
                                <p className="mt-1 text-xs text-slate-600">
                                    {helperIsMe ? 'Con tu servicio' : `Con su servicio`}{' '}
                                    <Link href={`/services/${step.service.id}`} className="font-medium text-slate-700 underline hover:text-slate-900">
                                        {step.service.title}
                                    </Link>{' '}
                                    · {step.service.category}
                                </p>
                                <p className="mt-auto pt-2 text-xs font-semibold">
                                    {helperIsMe ? (
                                        <Link href={`/help-requests/${step.request.id}`} className="tap text-emerald-700 hover:underline">
                                            Ofrecerme →
                                        </Link>
                                    ) : helpedIsMe ? (
                                        <Link href={`/services/${step.service.id}`} className="tap text-emerald-700 hover:underline">
                                            Solicitar este servicio →
                                        </Link>
                                    ) : (
                                        <span className="text-slate-600">Lo acuerdan entre ellos</span>
                                    )}
                                </p>
                            </div>
                            {i < steps.length - 1 && (
                                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-emerald-600" />
                            )}
                        </li>
                    );
                })}
            </ol>
            <p className="mt-3 text-xs text-slate-600">
                Cada paso es un intercambio normal: solicita u ofrece ayuda como siempre. La cadena solo os ayuda a encontraros.
            </p>
        </Section>
    );
}
