import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { CheckCircle2, Plus } from 'lucide-react';
import { ExchangeStatus, ServiceStatus, TransactionType } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { formatHours } from '@/lib/format';
import HeroSearch, { HeroSearchForm } from '@/components/HeroSearch';
import HoursRing from '@/components/HoursRing';
import { buttonClass } from '@/components/ui/button';

/**
 * Cabecera de la portada con sesión (Hito 8): buscador y monedero de horas.
 *
 * El título es estático (forma parte del HTML inicial y se pinta al momento,
 * LCP); el saldo llega después, en un hueco reservado para no mover nada (CLS).
 * En el móvil es compacta, para que el catálogo quede cerca: título, buscador
 * y el saldo en una línea. Solo se enseñan datos reales. A los visitantes sin
 * cookie de sesión src/proxy.ts les sirve /inicio-visitante.
 */
export default function HomeHero() {
    return (
        <section className="hero-surface rounded-3xl p-5 text-white sm:p-8 lg:p-12">
            <div className="grid items-center gap-5 lg:grid-cols-[1.3fr_1fr] lg:gap-12">
                <div className="min-w-0">
                    <Suspense fallback={<p className="hidden h-7 lg:block" aria-hidden="true" />}>
                        <ActiveServices />
                    </Suspense>
                    <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:mt-4 lg:text-5xl lg:leading-[1.08]">
                        Tu tiempo es la moneda del campus.
                    </h1>
                    <p className="mt-3 hidden max-w-lg text-pretty leading-relaxed sm:block">
                        Enseña lo que dominas, aprende lo que te falta. Una hora tuya vale lo mismo que la de cualquier otro
                        estudiante.
                    </p>
                    <div className="mt-4 sm:mt-6">
                        <Suspense fallback={<HeroSearchForm />}>
                            <HeroSearch />
                        </Suspense>
                    </div>
                </div>

                <Suspense
                    fallback={
                        <div aria-hidden="true">
                            <div className="h-5 lg:hidden" />
                            <div className="mx-auto hidden h-[17rem] w-full max-w-sm rounded-3xl bg-white/20 lg:block" />
                        </div>
                    }
                >
                    <Wallet />
                </Suspense>
            </div>
        </section>
    );
}

async function ActiveServices() {
    await connection();
    const count = await prisma.service.count({ where: { status: ServiceStatus.ACTIVE } });
    return (
        <p className="hidden h-7 w-fit items-center gap-2 rounded-full bg-ink/25 px-3 text-xs font-semibold ring-1 ring-white/30 lg:flex">
            <span aria-hidden="true" className="size-2 rounded-full bg-white" />
            {count} {count === 1 ? 'servicio activo' : 'servicios activos'} ahora mismo
        </p>
    );
}

async function getMember() {
    // Solo en cada petición: el cliente de Supabase lee la hora (caducidad del
    // token) y con cacheComponents eso no puede ocurrir en un prerenderizado.
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const [member, completed, lastIncome] = await Promise.all([
        prisma.user.findUnique({
            where: { id: user.id },
            select: { availableHours: true, heldHours: true, university: { select: { name: true, acronym: true } } },
        }),
        prisma.exchange.count({
            where: { status: ExchangeStatus.COMPLETED, OR: [{ requesterId: user.id }, { providerId: user.id }] },
        }),
        prisma.transaction.findFirst({
            where: { userId: user.id, type: TransactionType.INCOME },
            orderBy: { createdAt: 'desc' },
            select: { amount: true, exchange: { select: { service: { select: { title: true } } } } },
        }),
    ]);
    return member && { ...member, completed, lastIncome };
}

async function Wallet() {
    const member = await getMember();

    // Cookie caducada o sin perfil: invitación a entrar en lugar del saldo
    if (!member) {
        return (
            <p className="text-sm">
                <Link href="/login" className="font-semibold underline underline-offset-2">
                    Entra
                </Link>{' '}
                para ver tu saldo y solicitar servicios.
            </p>
        );
    }

    const { availableHours, heldHours, completed, lastIncome, university } = member;
    const total = availableHours + heldHours;
    const incomeTitle = lastIncome?.exchange?.service?.title;

    return (
        <>
            {/* Móvil y tableta: una línea */}
            <p className="text-sm lg:hidden">
                Tienes <strong>{formatHours(availableHours)} disponibles</strong>
                {heldHours > 0 && (
                    <>
                        {' '}
                        y <strong>{formatHours(heldHours)} reservadas</strong>
                    </>
                )}
                .
            </p>

            <div className="mx-auto hidden w-full max-w-sm rounded-3xl bg-white p-6 text-ink shadow-lift lg:block">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">Tu monedero</h2>
                    {university && (
                        <span className="truncate rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                            {university.acronym || university.name}
                        </span>
                    )}
                </div>
                <div className="mt-4 flex items-center gap-5">
                    <HoursRing share={total > 0 ? availableHours / total : 0} value={formatHours(availableHours)} caption="libres" />
                    <dl className="flex-1 space-y-2.5 text-sm">
                        <Row dot="bg-brand-600" label="Disponibles" value={formatHours(availableHours)} />
                        <Row dot="bg-amber-500" label="Reservadas" value={formatHours(heldHours)} valueClass="text-amber-700" />
                        <Row dot="bg-emerald-500" label="Completados" value={String(completed)} />
                    </dl>
                </div>
                {lastIncome && incomeTitle && (
                    <p className="mt-4 flex items-center gap-2 text-xs text-slate-600">
                        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-emerald-600" />
                        <span className="truncate">
                            Último cobro: <strong className="text-ink">+{formatHours(lastIncome.amount)}</strong> · {incomeTitle}
                        </span>
                    </p>
                )}
                <Link href="/services/new" className={buttonClass('cta', 'md', 'mt-4 w-full !py-3')}>
                    <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} />
                    Publicar un servicio
                </Link>
            </div>
        </>
    );
}

function Row({ dot, label, value, valueClass = '' }: { dot: string; label: string; value: string; valueClass?: string }) {
    return (
        <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-slate-600">
                <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
                {label}
            </dt>
            <dd className={`font-bold ${valueClass}`}>{value}</dd>
        </div>
    );
}
