import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Scale, type LucideIcon } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import { formatNumber } from '@/lib/format';

/**
 * Cabecera de las fichas (Hito 8): a la izquierda qué es y quién lo ofrece; a
 * la derecha, una tarjeta blanca con el coste y las acciones. En el móvil la
 * tarjeta va justo debajo del título, antes que la descripción.
 */
export default function DetailHero({
    backHref,
    backLabel,
    chips,
    title,
    facts,
    person,
    action,
    actionId,
}: {
    backHref: string;
    backLabel: string;
    chips?: ReactNode;
    title: ReactNode;
    facts?: ReactNode;
    person?: { id: string; name: string; detail?: ReactNode; isMe?: boolean };
    /** Contenido de la tarjeta blanca */
    action?: ReactNode;
    /** Ancla de la tarjeta (la usa la barra fija del móvil) */
    actionId?: string;
}) {
    return (
        <section className="hero-surface rounded-3xl p-5 text-white sm:p-8 lg:p-12">
            <div className={`grid items-center gap-6 lg:gap-12 ${action ? 'lg:grid-cols-[1.4fr_1fr]' : ''}`}>
                <div className="min-w-0">
                    <Link
                        href={backHref}
                        className="tap group inline-flex items-center gap-2 rounded-full bg-ink/25 py-1 pl-1.5 pr-3.5 text-xs font-semibold ring-1 ring-white/30 transition hover:bg-white hover:text-brand-700"
                    >
                        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-white text-brand-700">
                            <ArrowLeft className="size-3.5" />
                        </span>
                        {backLabel}
                    </Link>
                    {chips && <div className="mt-5 flex flex-wrap items-center gap-2 lg:mt-7">{chips}</div>}
                    <h1 className={`${chips ? 'mt-3 lg:mt-4' : 'mt-5 lg:mt-7'} text-balance break-words text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]`}>
                        {title}
                    </h1>
                    {facts && <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm lg:mt-6">{facts}</ul>}
                    {person && (
                        <div className="mt-5 flex items-center gap-3 lg:mt-7">
                            <Avatar name={person.name} className="ring-2 ring-white/50" />
                            <div className="min-w-0 text-sm leading-snug">
                                <p>
                                    <Link href={`/users/${person.id}`} className="tap-area font-semibold hover:underline">
                                        {person.name}
                                    </Link>
                                    {person.isMe && ' (tú)'}
                                </p>
                                {person.detail && <p>{person.detail}</p>}
                            </div>
                        </div>
                    )}
                </div>

                {action && (
                    <div
                        id={actionId}
                        className="mx-auto w-full max-w-md scroll-mt-20 rounded-3xl bg-white p-5 text-ink shadow-lift sm:p-6 lg:max-w-sm"
                    >
                        {action}
                    </div>
                )}
            </div>
        </section>
    );
}

/** Etiqueta sobre el degradado; `solid` para la principal (la categoría) */
export function HeroChip({ icon: Icon, solid = false, children }: { icon?: LucideIcon; solid?: boolean; children: ReactNode }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                solid ? 'bg-white text-brand-700' : 'bg-ink/25 ring-1 ring-white/30'
            }`}
        >
            {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />}
            {children}
        </span>
    );
}

/** Dato con icono bajo el título */
export function HeroFact({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
    return (
        <li className="inline-flex items-center gap-2">
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="first-letter:uppercase">{children}</span>
        </li>
    );
}

/** Coste en grande, dentro de la tarjeta de acción */
export function HoursPrice({ label, hours }: { label: string; hours: number }) {
    return (
        <div>
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">{label}</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    <Scale aria-hidden="true" className="size-3" />1 h = 1 h
                </span>
            </div>
            <p className="mt-2 flex items-baseline gap-2">
                <span className="text-gradient pb-1 text-5xl font-extrabold leading-none tracking-tight lg:text-6xl">{formatNumber(hours)}</span>
                <span className="text-lg font-bold">{hours === 1 ? 'hora' : 'horas'}</span>
            </p>
        </div>
    );
}
