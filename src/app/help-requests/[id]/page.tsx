import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    ReportStatus,
    ServiceModality,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import Navbar from '@/components/Navbar';
import BadgeIcons from '@/components/BadgeIcons';
import { getBadgesForUsers } from '@/lib/badges';
import ReportButton from '@/components/ReportButton';
import { HELP_OFFER_STATUS_BADGES, HELP_REQUEST_STATUS_BADGES } from '@/lib/help-requests';
import { acceptOffer, closeHelpRequest, offerHelp, withdrawOffer } from '../actions';
import Alert from '@/components/Alert';
import { formatHours, formatHoursLong, formatRating } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

function OfferForm({ requestId, again }: { requestId: string; again: boolean }) {
    return (
        <form action={offerHelp.bind(null, requestId)} className="space-y-3">
            <label className="block text-xs font-medium text-slate-600">
                Mensaje para el autor (opcional)
                <textarea
                    name="message"
                    rows={3}
                    maxLength={500}
                    placeholder="Cuéntale por qué puedes ayudarle y tu disponibilidad..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
            </label>
            <SubmitButton
                pendingLabel="Enviando…"
                className="tap w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
            >
                {again ? 'Volver a ofrecerme' : '🙋 Ofrecer ayuda'}
            </SubmitButton>
        </form>
    );
}

async function HelpRequestDetail({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string; created?: string; offered?: string; reported?: string }>;
}) {
    await connection();
    const [{ id }, { error, created, offered, reported }] = await Promise.all([params, searchParams]);

    const helpRequest = await prisma.helpRequest.findUnique({
        where: { id },
        include: {
            requester: {
                select: {
                    id: true,
                    name: true,
                    bio: true,
                    ratingAvg: true,
                    ratingCount: true,
                    universityOrArea: true,
                    university: { select: { name: true, acronym: true } },
                    campusCenter: { select: { name: true, municipality: true } },
                },
            },
            offers: {
                include: {
                    helper: {
                        select: {
                            id: true,
                            name: true,
                            ratingAvg: true,
                            ratingCount: true,
                            university: { select: { acronym: true, name: true } },
                        },
                    },
                },
                orderBy: { createdAt: 'asc' },
            },
            exchanges: {
                select: { id: true, status: true, providerId: true },
                orderBy: { createdAt: 'desc' },
            },
        },
    });

    if (!helpRequest) {
        notFound();
    }

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    // Insignias del autor y de todos los que se ofrecen, en una sola tanda de consultas
    const [currentUser, badgesByUser] = await Promise.all([
        authUser
            ? prisma.user.findUnique({
                where: { id: authUser.id },
                select: { id: true, availableHours: true },
            })
            : Promise.resolve(null),
        getBadgesForUsers([helpRequest.requesterId, ...helpRequest.offers.map((o) => o.helperId)]),
    ]);

    // Denuncias: si yo ya la denuncié y si moderación la ha retirado
    const [myReports, moderationRemovals] = await Promise.all([
        currentUser && currentUser.id !== helpRequest.requesterId
            ? prisma.report.count({ where: { reporterId: currentUser.id, helpRequestId: helpRequest.id } })
            : Promise.resolve(0),
        prisma.report.count({
            where: { helpRequestId: helpRequest.id, status: ReportStatus.ACTION_TAKEN },
        }),
    ]);
    const removedByModeration = moderationRemovals > 0 && helpRequest.status === HelpRequestStatus.CLOSED;

    const isOwner = currentUser?.id === helpRequest.requesterId;
    const myOffer = currentUser
        ? helpRequest.offers.find((o) => o.helperId === currentUser.id)
        : undefined;
    const activeExchange = helpRequest.exchanges.find(
        (ex) => ex.status !== ExchangeStatus.CANCELLED
    );
    const isParticipant =
        Boolean(activeExchange) &&
        (isOwner || activeExchange?.providerId === currentUser?.id);
    const visibleOffers = helpRequest.offers.filter((o) => o.status !== HelpOfferStatus.WITHDRAWN);
    const pendingOffersCount = helpRequest.offers.filter(
        (o) => o.status === HelpOfferStatus.PENDING
    ).length;
    const hasEnoughHours = (currentUser?.availableHours ?? 0) >= helpRequest.hoursOffered;
    const isOpen = helpRequest.status === HelpRequestStatus.OPEN;
    const statusBadge = HELP_REQUEST_STATUS_BADGES[helpRequest.status];
    const requester = helpRequest.requester;
    const affiliation = requester.university
        ? `${requester.university.name}${requester.university.acronym ? ` (${requester.university.acronym})` : ''}`
        : requester.universityOrArea;

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <Link href="/?tab=requests" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al tablón «Busco ayuda»
                </Link>
            </div>

            {reported === '1' && (
                <Alert variant="success">
                    ✓ Denuncia enviada. El equipo de moderación la revisará. Gracias por ayudar a cuidar la comunidad.
                </Alert>
            )}
            {removedByModeration && (
                <div className="p-3.5 rounded-xl border text-sm bg-red-50 border-red-200 text-red-800">
                    🚫 Esta petición ha sido retirada por el equipo de moderación.
                </div>
            )}
            {created === '1' && (
                <Alert variant="success">
                    ✓ Petición publicada. Te avisaremos cuando alguien se ofrezca.
                </Alert>
            )}
            {offered === '1' && (
                <Alert variant="success">
                    ✓ Oferta enviada. El autor recibirá una notificación.
                </Alert>
            )}
            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Columna principal: detalle y ofertas */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-50 text-rose-700">
                                🙋 Busco ayuda
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
                                {helpRequest.category}
                            </span>
                            <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                                {helpRequest.modality === ServiceModality.ONLINE ? '💻 Online' : '📍 Presencial'}
                            </span>
                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-md ${statusBadge.style}`}>
                                {statusBadge.label}
                            </span>
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{helpRequest.title}</h1>
                        <p className="text-xs text-slate-500">
                            Publicada el {dateFormatter.format(helpRequest.createdAt)}
                        </p>
                        <p className="text-slate-700 text-sm sm:text-base whitespace-pre-line leading-relaxed">
                            {helpRequest.description}
                        </p>
                    </div>

                    {/* Lista de ofertas: completa para el autor */}
                    {isOwner && (
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                            <h2 className="text-base font-bold text-slate-900">
                                Personas que se ofrecen ({visibleOffers.length})
                            </h2>

                            {isOpen && pendingOffersCount > 0 && !hasEnoughHours && (
                                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                                    Ahora mismo no tienes {formatHours(helpRequest.hoursOffered)} disponibles: no
                                    podrás aceptar ninguna oferta hasta recuperar saldo.
                                </div>
                            )}

                            {visibleOffers.length === 0 ? (
                                <p className="text-sm text-slate-500 italic">
                                    Todavía nadie se ha ofrecido. Te avisaremos con una notificación.
                                </p>
                            ) : (
                                <ul className="divide-y divide-slate-100">
                                    {visibleOffers.map((offer) => {
                                        const badge = HELP_OFFER_STATUS_BADGES[offer.status];
                                        const canAccept =
                                            isOpen && offer.status === HelpOfferStatus.PENDING && hasEnoughHours;
                                        return (
                                            <li key={offer.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/users/${offer.helper.id}`}
                                                            className="tap-area text-sm font-semibold text-slate-800 hover:text-indigo-600"
                                                        >
                                                            {offer.helper.name}
                                                        </Link>
                                                        <p className="text-xs text-slate-500">
                                                            {offer.helper.ratingCount > 0
                                                                ? `⭐ ${formatRating(offer.helper.ratingAvg)} (${offer.helper.ratingCount})`
                                                                : 'Nuevo miembro'}
                                                            {offer.helper.university
                                                                ? ` · 🎓 ${offer.helper.university.acronym || offer.helper.university.name}`
                                                                : ''}
                                                        </p>
                                                        {badgesByUser.get(offer.helper.id)?.some((b) => b.earned) && (
                                                            <div className="mt-1">
                                                                <BadgeIcons badges={badgesByUser.get(offer.helper.id) ?? []} uid={offer.id} withNames />
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${badge.style}`}>
                                                            {badge.label}
                                                        </span>
                                                        {canAccept && (
                                                            <form action={acceptOffer.bind(null, offer.id)}>
                                                                <SubmitButton
                                                                    pendingLabel="Aceptando…"
                                                                    className="tap bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-emerald-700 transition cursor-pointer"
                                                                >
                                                                    Aceptar ({formatHours(helpRequest.hoursOffered)})
                                                                </SubmitButton>
                                                            </form>
                                                        )}
                                                    </div>
                                                </div>
                                                {offer.message && (
                                                    <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3 whitespace-pre-line">
                                                        {offer.message}
                                                    </p>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    )}
                </div>

                {/* Columna lateral: acción principal y autor */}
                <div className="space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ofrece</p>
                            <p className="text-2xl font-bold text-indigo-600 mt-1">
                                {formatHoursLong(helpRequest.hoursOffered)}
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                                Se reservan del saldo del autor cuando elige ayudante y se pagan al confirmar el servicio.
                            </p>
                        </div>

                        {isParticipant && activeExchange && (
                            <Link
                                href={`/exchanges/${activeExchange.id}`}
                                className="tap block text-center w-full bg-slate-900 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-600 transition"
                            >
                                Ir al intercambio →
                            </Link>
                        )}

                        {!currentUser ? (
                            isOpen && (
                                <Link
                                    href="/login"
                                    className="tap block text-center w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                                >
                                    Inicia sesión para ofrecer ayuda
                                </Link>
                            )
                        ) : isOwner ? (
                            isOpen && (
                                <form action={closeHelpRequest.bind(null, helpRequest.id)} className="pt-2 border-t border-slate-100">
                                    <ConfirmButton
                                        className="w-full py-2 px-4 rounded-lg text-sm font-medium"
                                        question="¿Cerrar la petición? Dejará de aparecer en el tablón y no admitirá más ofertas. No se puede reabrir."
                                        confirmLabel="Sí, cerrar"
                                        pendingLabel="Cerrando…"
                                    >
                                        🔒 Cerrar petición
                                    </ConfirmButton>
                                    <p className="text-xs text-slate-500 mt-2">
                                        Dejará de aparecer en el tablón y no admitirá más ofertas.
                                    </p>
                                </form>
                            )
                        ) : myOffer && myOffer.status !== HelpOfferStatus.WITHDRAWN ? (
                            <div className="space-y-3 pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-500">Tu oferta:</span>
                                    <span
                                        className={`font-semibold px-2 py-0.5 rounded-md ${HELP_OFFER_STATUS_BADGES[myOffer.status].style}`}
                                    >
                                        {HELP_OFFER_STATUS_BADGES[myOffer.status].label}
                                    </span>
                                </div>
                                {myOffer.status === HelpOfferStatus.PENDING &&
                                    (isOpen ? (
                                        <form action={withdrawOffer.bind(null, myOffer.id)}>
                                            <ConfirmButton
                                                className="w-full py-2 px-4 rounded-lg text-sm font-medium"
                                                question="¿Retirar tu oferta? El autor dejará de verla entre las propuestas."
                                                confirmLabel="Sí, retirar"
                                                pendingLabel="Retirando…"
                                            >
                                                Retirar mi oferta
                                            </ConfirmButton>
                                        </form>
                                    ) : (
                                        <p className="text-xs text-slate-500">
                                            {helpRequest.status === HelpRequestStatus.MATCHED
                                                ? 'El autor ha elegido a otra persona por ahora.'
                                                : 'La petición se ha cerrado.'}
                                        </p>
                                    ))}
                            </div>
                        ) : isOpen ? (
                            <div className="pt-2 border-t border-slate-100">
                                <OfferForm requestId={helpRequest.id} again={Boolean(myOffer)} />
                            </div>
                        ) : (
                            !isParticipant && (
                                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                                    Esta petición ya no admite ofertas.
                                </p>
                            )
                        )}

                        {currentUser && !isOwner && !removedByModeration && (
                            <div className="pt-2 border-t border-slate-100">
                                <ReportButton
                                    targetType="helpRequest"
                                    targetId={helpRequest.id}
                                    alreadyReported={myReports > 0}
                                />
                            </div>
                        )}
                    </div>

                    {/* Ficha del autor */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
                        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Publicado por
                        </h3>
                        <Link
                            href={`/users/${requester.id}`}
                            className="tap-area block text-lg font-bold text-slate-900 hover:text-indigo-600 transition"
                        >
                            {requester.name}
                        </Link>
                        {affiliation && <p className="text-xs text-slate-600">🎓 {affiliation}</p>}
                        {requester.campusCenter && (
                            <p className="text-xs text-slate-500">
                                🏛️ {requester.campusCenter.name} ({requester.campusCenter.municipality})
                            </p>
                        )}
                        <p className="text-xs text-slate-500">
                            {requester.ratingCount > 0
                                ? `⭐ ${formatRating(requester.ratingAvg)} (${requester.ratingCount} valoraciones)`
                                : 'Nuevo miembro'}
                        </p>
                        {badgesByUser.get(requester.id)?.some((b) => b.earned) && (
                            <BadgeIcons badges={badgesByUser.get(requester.id) ?? []} uid="requester" withNames />
                        )}
                        {requester.bio && (
                            <p className="text-sm text-slate-600 pt-2 border-t border-slate-100">{requester.bio}</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function HelpRequestPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string; created?: string; offered?: string; reported?: string }>;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando petición...</div>}>
                    <HelpRequestDetail params={params} searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
