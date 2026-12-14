import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ExchangeStatus, WorkshopStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import { CalendarDays, CheckCircle2, Clock, Users } from 'lucide-react';
import DetailHero, { HeroChip, HeroFact, HoursPrice } from '@/components/DetailHero';
import PersonCard from '@/components/PersonCard';
import { categoryIcon } from '@/lib/category-icons';
import { buttonClass } from '@/components/ui/button';
import Avatar from '@/components/ui/Avatar';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';
import { getBadgesForUsers } from '@/lib/badges';
import { computeWorkshopSplit, formatHours, hasStarted } from '@/lib/workshops';
import { cancelExchange } from '@/app/exchanges/actions';
import { bookWorkshop, cancelWorkshop } from '../actions';
import Alert from '@/components/Alert';
import { formatRating } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';
import HoursExplainer from '@/components/HoursExplainer';
import { HeroDetailSkeleton } from '@/components/Skeletons';
import StatusBadge from '@/components/StatusBadge';
import ModalityLabel from '@/components/ModalityLabel';

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
});

const BOOKING_STATUS: Partial<Record<ExchangeStatus, { label: string; style: string }>> = {
    ACCEPTED: { label: 'Reservada', style: 'bg-brand-50 text-brand-700' },
    COMPLETED: { label: 'Asistencia confirmada', style: 'bg-emerald-50 text-emerald-700' },
    DISPUTED: { label: 'En disputa', style: 'bg-red-50 text-red-700' },
};

type SearchParams = { error?: string; created?: string; booked?: string; cancelled?: string };

async function WorkshopDetail({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<SearchParams>;
}) {
    await connection();
    const [{ id }, { error, created, booked, cancelled }] = await Promise.all([params, searchParams]);

    const workshop = await prisma.workshop.findUnique({
        where: { id },
        include: {
            provider: {
                select: {
                    id: true,
                    name: true,
                    bio: true,
                    ratingAvg: true,
                    ratingCount: true,
                    universityOrArea: true,
                    university: { select: { name: true, acronym: true } },
                },
            },
            exchanges: {
                where: { status: { not: ExchangeStatus.CANCELLED } },
                select: {
                    id: true,
                    status: true,
                    requesterId: true,
                    requester: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'asc' },
            },
        },
    });

    if (!workshop) {
        notFound();
    }

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    const [currentUser, badgesByUser] = await Promise.all([
        authUser
            ? prisma.user.findUnique({ where: { id: authUser.id }, select: { id: true, availableHours: true } })
            : Promise.resolve(null),
        getBadgesForUsers([workshop.providerId]),
    ]);

    const isProvider = currentUser?.id === workshop.providerId;
    const myBooking = currentUser ? workshop.exchanges.find((ex) => ex.requesterId === currentUser.id) : undefined;
    const started = hasStarted(workshop.scheduledAt);
    const isCancelled = workshop.status === WorkshopStatus.CANCELLED;
    const seatsLeft = Math.max(0, workshop.maxParticipants - workshop.bookedCount);
    const canBook = !isCancelled && !started && seatsLeft > 0;
    const hasEnoughHours = (currentUser?.availableHours ?? 0) >= workshop.durationHours;
    const current = computeWorkshopSplit(workshop.durationHours, workshop.bookedCount);
    const provider = workshop.provider;
    const providerDetail = [
        provider.university?.acronym || provider.university?.name || provider.universityOrArea,
        provider.ratingCount > 0 ? `${formatRating(provider.ratingAvg)} de valoración` : 'Nuevo miembro',
    ]
        .filter(Boolean)
        .join(' · ');

    const statusBadge = isCancelled
        ? { label: 'Cancelado', style: 'bg-slate-200 text-slate-700' }
        : started
            ? { label: 'Celebrado', style: 'bg-emerald-100 text-emerald-800' }
            : seatsLeft === 0
                ? { label: 'Completo', style: 'bg-amber-100 text-amber-800' }
                : { label: 'Abierto', style: 'bg-emerald-100 text-emerald-800' };

    return (
        <div className="space-y-6">
            {created === '1' && (
                <Alert variant="success">
                    Taller publicado. Te avisaremos cada vez que alguien reserve plaza.
                </Alert>
            )}
            {booked === '1' && (
                <Alert variant="success">
                    Plaza reservada. Hemos reservado {formatHours(workshop.durationHours)} de tu saldo; se pagan
                    cuando confirmes, después del taller, que se ha celebrado.
                </Alert>
            )}
            {cancelled === '1' && (
                <Alert variant="success">
                    Taller cancelado. Hemos devuelto las horas a todas las personas que habían reservado.
                </Alert>
            )}
            {error && (
                <Alert variant="error">{error}</Alert>
            )}

            <DetailHero
                backHref="/?tab=workshops"
                backLabel="Volver a los talleres"
                title={workshop.title}
                chips={
                    <>
                        <HeroChip solid icon={Users}>
                            Taller grupal
                        </HeroChip>
                        <HeroChip icon={categoryIcon(workshop.category)}>{workshop.category}</HeroChip>
                        <HeroChip>
                            <ModalityLabel modality={workshop.modality} />
                        </HeroChip>
                        <StatusBadge badge={statusBadge} />
                    </>
                }
                facts={
                    <>
                        <HeroFact icon={CalendarDays}>
                            <strong>{dateFormatter.format(workshop.scheduledAt)}</strong>
                        </HeroFact>
                        <HeroFact icon={Clock}>Dura {formatHours(workshop.durationHours)}</HeroFact>
                    </>
                }
                person={{ id: provider.id, name: provider.name, detail: providerDetail, isMe: isProvider }}
                action={
                    <div className="space-y-4">
                        <HoursPrice label="Precio por asistente" hours={workshop.durationHours} />

                        <div className="text-sm text-slate-700 space-y-1">
                            <p>
                                <strong>{workshop.bookedCount}</strong> de {workshop.maxParticipants} plazas
                                reservadas
                                {!isCancelled && !started && (
                                    <>
                                        {' '}
                                        · <strong>{seatsLeft}</strong> libres
                                    </>
                                )}
                            </p>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
                                <div
                                    className="h-full rounded-full bg-violet-600"
                                    style={{ width: `${Math.min(100, (workshop.bookedCount / workshop.maxParticipants) * 100)}%` }}
                                />
                            </div>
                            {workshop.bookedCount > 0 && !isCancelled && (
                                <p className="text-xs text-slate-600 pt-1">
                                    Con {workshop.bookedCount} {workshop.bookedCount === 1 ? 'asistente' : 'asistentes'}:{' '}
                                    {formatHours(current.providerTotal)} para el ponente y{' '}
                                    <Link href="#fondo" className="text-violet-700 font-medium">
                                        {formatHours(current.fundTotal)} para el Fondo Comunitario
                                    </Link>
                                    .
                                </p>
                            )}
                        </div>

                        <div className="pt-3 border-t border-line space-y-3">
                            {isProvider ? (
                                !isCancelled && !started ? (
                                    <form action={cancelWorkshop.bind(null, workshop.id)} className="space-y-2">
                                        <ConfirmButton
                                            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold"
                                            question={`¿Cancelar el taller? Se devolverán las horas a ${
                                                workshop.bookedCount === 1 ? 'la persona' : `las ${workshop.bookedCount} personas`
                                            } con reserva y recibirán un aviso. No se puede deshacer.`}
                                            confirmLabel="Sí, cancelar el taller"
                                            pendingLabel="Cancelando…"
                                        >
                                            Cancelar el taller
                                        </ConfirmButton>
                                        <p className="text-xs text-slate-600">
                                            Se devolverán las horas a todas las personas con reserva y recibirán un aviso.
                                        </p>
                                    </form>
                                ) : (
                                    <p className="text-xs text-slate-600">
                                        {isCancelled
                                            ? 'Has cancelado este taller.'
                                            : 'Cobrarás cuando cada asistente confirme que el taller se ha celebrado.'}
                                    </p>
                                )
                            ) : myBooking ? (
                                <>
                                    <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                                        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                                        Tienes plaza en este taller
                                    </p>
                                    <Link
                                        href={`/exchanges/${myBooking.id}`}
                                        className={buttonClass('cta', 'md', 'w-full !py-3')}
                                    >
                                        {started ? 'Confirmar asistencia →' : 'Ver mi reserva →'}
                                    </Link>
                                    {!started && myBooking.status === ExchangeStatus.ACCEPTED && (
                                        <form action={cancelExchange.bind(null, myBooking.id)}>
                                            <ConfirmButton
                                                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold"
                                                question={`¿Cancelar tu reserva? Recuperarás ${formatHours(workshop.durationHours)} y tu plaza quedará libre para otra persona.`}
                                                confirmLabel="Sí, cancelar"
                                                pendingLabel="Cancelando…"
                                            >
                                                Cancelar mi reserva
                                            </ConfirmButton>
                                            <p className="text-xs text-slate-600 mt-2">
                                                Puedes cancelar hasta que empiece el taller y recuperas tus horas.
                                            </p>
                                        </form>
                                    )}
                                </>
                            ) : !canBook ? (
                                <p className="text-xs text-slate-600">
                                    {isCancelled
                                        ? 'Este taller se ha cancelado.'
                                        : started
                                            ? 'Este taller ya se ha celebrado.'
                                            : 'No quedan plazas libres.'}
                                </p>
                            ) : !currentUser ? (
                                <Link
                                    href="/login"
                                    className={buttonClass('cta', 'md', 'w-full !py-3')}
                                >
                                    Inicia sesión para reservar
                                </Link>
                            ) : hasEnoughHours ? (
                                <form action={bookWorkshop.bind(null, workshop.id)}>
                                    <SubmitButton
                                        pendingLabel="Reservando…"
                                        className={buttonClass('cta', 'md', 'w-full !py-3')}
                                    >
                                        Reservar plaza ({formatHours(workshop.durationHours)})
                                    </SubmitButton>
                                    <p className="mt-2 text-xs text-slate-600">
                                        Reservaremos {formatHours(workshop.durationHours)} de tu saldo. Se pagan cuando
                                        confirmes, después del taller, que se ha celebrado; si cancelas antes, vuelven a ti.{' '}
                                        <HoursExplainer id="workshop" label="¿Cómo funciona?" />
                                    </p>
                                </form>
                            ) : (
                                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                                    Necesitas {formatHours(workshop.durationHours)} disponibles para reservar. Ahora
                                    tienes {formatHours(currentUser.availableHours)}.
                                </div>
                            )}
                        </div>
                    </div>
                }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="space-y-6">
                    <section className="rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">Descripción del taller</h2>
                        <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-slate-700">
                            {workshop.description}
                        </p>
                    </section>

                    <CommunityFundExplainer
                        durationHours={workshop.durationHours}
                        maxParticipants={workshop.maxParticipants}
                        bookedCount={workshop.bookedCount}
                    />

                    {/* Asistentes: solo el ponente ve los nombres */}
                    {isProvider && (
                        <div className="space-y-4 rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
                            <h2 className="text-lg font-bold tracking-tight text-ink">
                                Asistentes ({workshop.exchanges.length}/{workshop.maxParticipants})
                            </h2>
                            {workshop.exchanges.length === 0 ? (
                                <p className="text-sm text-slate-600">
                                    Todavía no hay reservas. Te avisaremos con una notificación.
                                </p>
                            ) : (
                                <ul className="divide-y divide-slate-100">
                                    {workshop.exchanges.map((ex) => {
                                        const badge = BOOKING_STATUS[ex.status];
                                        return (
                                            <li key={ex.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                                                <span className="flex min-w-0 items-center gap-3">
                                                    <Avatar name={ex.requester.name} size="sm" />
                                                    <Link
                                                        href={`/users/${ex.requester.id}`}
                                                        className="tap-area text-sm font-semibold text-ink hover:text-brand-700"
                                                    >
                                                        {ex.requester.name}
                                                    </Link>
                                                </span>
                                                {badge && (
                                                    <StatusBadge badge={badge} size="sm" />
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    )}
                </div>

                <aside className="lg:sticky lg:top-24 lg:self-start">
                    <PersonCard
                        heading="Imparte"
                        person={provider}
                        badges={badgesByUser.get(provider.id) ?? []}
                        uid="provider"
                    />
                </aside>
            </div>
        </div>
    );
}

export default function WorkshopPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<SearchParams>;
}) {
    return (
        <PageShell width="list">
            <Suspense fallback={<HeroDetailSkeleton label="Cargando el taller…" />}>
                <WorkshopDetail params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}
