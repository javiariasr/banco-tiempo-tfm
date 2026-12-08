import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ExchangeStatus, ServiceModality, WorkshopStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import Navbar from '@/components/Navbar';
import BadgeIcons from '@/components/BadgeIcons';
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
    ACCEPTED: { label: 'Reservada', style: 'bg-indigo-50 text-indigo-700' },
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
    const affiliation = provider.university
        ? `${provider.university.name}${provider.university.acronym ? ` (${provider.university.acronym})` : ''}`
        : provider.universityOrArea;

    const statusBadge = isCancelled
        ? { label: 'Cancelado', style: 'bg-slate-200 text-slate-700' }
        : started
            ? { label: 'Celebrado', style: 'bg-emerald-100 text-emerald-800' }
            : seatsLeft === 0
                ? { label: 'Completo', style: 'bg-amber-100 text-amber-800' }
                : { label: 'Abierto', style: 'bg-emerald-100 text-emerald-800' };

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <Link href="/?tab=workshops" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver a los talleres
                </Link>
            </div>

            {created === '1' && (
                <Alert variant="success">
                    ✓ Taller publicado. Te avisaremos cada vez que alguien reserve plaza.
                </Alert>
            )}
            {booked === '1' && (
                <Alert variant="success">
                    ✓ Plaza reservada. Hemos reservado {formatHours(workshop.durationHours)} de tu saldo; se pagan
                    cuando confirmes, después del taller, que se ha celebrado.
                </Alert>
            )}
            {cancelled === '1' && (
                <Alert variant="success">
                    ✓ Taller cancelado. Hemos devuelto las horas a todas las personas que habían reservado.
                </Alert>
            )}
            {error && (
                <Alert variant="error">{error}</Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Columna principal */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-violet-50 text-violet-700">
                                👥 Taller grupal
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
                                {workshop.category}
                            </span>
                            <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                                {workshop.modality === ServiceModality.ONLINE ? '💻 Online' : '📍 Presencial'}
                            </span>
                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-md ${statusBadge.style}`}>
                                {statusBadge.label}
                            </span>
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{workshop.title}</h1>
                        <p className="text-sm font-medium text-slate-700 first-letter:uppercase">
                            📅 {dateFormatter.format(workshop.scheduledAt)} · ⏱️ {formatHours(workshop.durationHours)}
                        </p>
                        <p className="text-slate-700 text-sm sm:text-base whitespace-pre-line leading-relaxed">
                            {workshop.description}
                        </p>
                    </div>

                    <CommunityFundExplainer
                        durationHours={workshop.durationHours}
                        maxParticipants={workshop.maxParticipants}
                        bookedCount={workshop.bookedCount}
                    />

                    {/* Asistentes: solo el ponente ve los nombres */}
                    {isProvider && (
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                            <h2 className="text-base font-bold text-slate-900">
                                Asistentes ({workshop.exchanges.length}/{workshop.maxParticipants})
                            </h2>
                            {workshop.exchanges.length === 0 ? (
                                <p className="text-sm text-slate-500 italic">
                                    Todavía no hay reservas. Te avisaremos con una notificación.
                                </p>
                            ) : (
                                <ul className="divide-y divide-slate-100">
                                    {workshop.exchanges.map((ex) => {
                                        const badge = BOOKING_STATUS[ex.status];
                                        return (
                                            <li key={ex.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                                                <Link
                                                    href={`/users/${ex.requester.id}`}
                                                    className="tap-area text-sm font-medium text-slate-800 hover:text-indigo-600"
                                                >
                                                    {ex.requester.name}
                                                </Link>
                                                {badge && (
                                                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${badge.style}`}>
                                                        {badge.label}
                                                    </span>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    )}
                </div>

                {/* Columna lateral: precio, plazas y acción principal */}
                <div className="space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                Precio por asistente
                            </p>
                            <p className="text-2xl font-bold text-indigo-600 mt-1">
                                {formatHours(workshop.durationHours)}
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                                Se retienen al reservar y se pagan cuando confirmas, después del taller, que se ha
                                celebrado.
                            </p>
                        </div>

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
                                    className="h-full bg-violet-500"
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

                        <div className="pt-2 border-t border-slate-100 space-y-3">
                            {isProvider ? (
                                !isCancelled && !started ? (
                                    <form action={cancelWorkshop.bind(null, workshop.id)} className="space-y-2">
                                        <ConfirmButton
                                            className="w-full py-2 px-4 rounded-lg text-sm font-medium"
                                            question={`¿Cancelar el taller? Se devolverán las horas a ${
                                                workshop.bookedCount === 1 ? 'la persona' : `las ${workshop.bookedCount} personas`
                                            } con reserva y recibirán un aviso. No se puede deshacer.`}
                                            confirmLabel="Sí, cancelar el taller"
                                            pendingLabel="Cancelando…"
                                        >
                                            Cancelar el taller
                                        </ConfirmButton>
                                        <p className="text-xs text-slate-500">
                                            Se devolverán las horas a todas las personas con reserva y recibirán un aviso.
                                        </p>
                                    </form>
                                ) : (
                                    <p className="text-xs text-slate-500">
                                        {isCancelled
                                            ? 'Has cancelado este taller.'
                                            : 'Cobrarás cuando cada asistente confirme que el taller se ha celebrado.'}
                                    </p>
                                )
                            ) : myBooking ? (
                                <>
                                    <p className="text-sm font-semibold text-emerald-700">✓ Tienes plaza en este taller</p>
                                    <Link
                                        href={`/exchanges/${myBooking.id}`}
                                        className="tap block text-center w-full bg-slate-900 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-600 transition"
                                    >
                                        {started ? 'Confirmar asistencia →' : 'Ver mi reserva →'}
                                    </Link>
                                    {!started && myBooking.status === ExchangeStatus.ACCEPTED && (
                                        <form action={cancelExchange.bind(null, myBooking.id)}>
                                            <ConfirmButton
                                                className="w-full py-2 px-4 rounded-lg text-sm font-medium"
                                                question={`¿Cancelar tu reserva? Recuperarás ${formatHours(workshop.durationHours)} y tu plaza quedará libre para otra persona.`}
                                                confirmLabel="Sí, cancelar"
                                                pendingLabel="Cancelando…"
                                            >
                                                Cancelar mi reserva
                                            </ConfirmButton>
                                            <p className="text-xs text-slate-500 mt-2">
                                                Puedes cancelar hasta que empiece el taller y recuperas tus horas.
                                            </p>
                                        </form>
                                    )}
                                </>
                            ) : !canBook ? (
                                <p className="text-xs text-slate-500">
                                    {isCancelled
                                        ? 'Este taller se ha cancelado.'
                                        : started
                                            ? 'Este taller ya se ha celebrado.'
                                            : 'No quedan plazas libres.'}
                                </p>
                            ) : !currentUser ? (
                                <Link
                                    href="/login"
                                    className="tap block text-center w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                                >
                                    Inicia sesión para reservar
                                </Link>
                            ) : hasEnoughHours ? (
                                <form action={bookWorkshop.bind(null, workshop.id)}>
                                    <SubmitButton
                                        pendingLabel="Reservando…"
                                        className="tap w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
                                    >
                                        👥 Reservar plaza ({formatHours(workshop.durationHours)})
                                    </SubmitButton>
                                    <p className="mt-2 text-xs text-slate-600">
                                        Reservaremos {formatHours(workshop.durationHours)} de tu saldo. Se pagan cuando
                                        confirmes, después del taller, que se ha celebrado; si cancelas antes, vuelven a ti.{' '}
                                        <HoursExplainer id="workshop" label="¿Cómo funciona?" />
                                    </p>
                                </form>
                            ) : (
                                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                                    Necesitas {formatHours(workshop.durationHours)} disponibles para reservar. Ahora
                                    tienes {formatHours(currentUser.availableHours)}.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Ficha del ponente */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
                        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Imparte</h3>
                        <Link
                            href={`/users/${provider.id}`}
                            className="tap-area block text-lg font-bold text-slate-900 hover:text-indigo-600 transition"
                        >
                            {provider.name}
                        </Link>
                        {affiliation && <p className="text-xs text-slate-600">🎓 {affiliation}</p>}
                        <p className="text-xs text-slate-500">
                            {provider.ratingCount > 0
                                ? `⭐ ${formatRating(provider.ratingAvg)} (${provider.ratingCount} valoraciones)`
                                : 'Nuevo miembro'}
                        </p>
                        {badgesByUser.get(provider.id)?.some((b) => b.earned) && (
                            <BadgeIcons badges={badgesByUser.get(provider.id) ?? []} uid="provider" withNames />
                        )}
                        {provider.bio && (
                            <p className="text-sm text-slate-600 pt-2 border-t border-slate-100">{provider.bio}</p>
                        )}
                    </div>
                </div>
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
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando taller...</div>}>
                    <WorkshopDetail params={params} searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
