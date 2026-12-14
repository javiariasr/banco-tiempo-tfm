import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    ReportStatus,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import { CalendarDays, HandHelping, Lock } from 'lucide-react';
import DetailHero, { HeroChip, HeroFact, HoursPrice } from '@/components/DetailHero';
import PersonCard from '@/components/PersonCard';
import { categoryIcon } from '@/lib/category-icons';
import { buttonClass } from '@/components/ui/button';
import BadgeIcons from '@/components/BadgeIcons';
import { getBadgesForUsers } from '@/lib/badges';
import ReportButton from '@/components/ReportButton';
import { HELP_OFFER_STATUS_BADGES, HELP_REQUEST_STATUS_BADGES } from '@/lib/help-requests';
import { acceptOffer, closeHelpRequest, offerHelp, withdrawOffer } from '../actions';
import Alert from '@/components/Alert';
import { formatHours, formatRating } from '@/lib/format';
import Avatar from '@/components/ui/Avatar';
import Rating from '@/components/ui/Rating';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';
import { HeroDetailSkeleton } from '@/components/Skeletons';
import StatusBadge from '@/components/StatusBadge';
import ModalityLabel from '@/components/ModalityLabel';

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

function OfferForm({ requestId, again }: { requestId: string; again: boolean }) {
    return (
        <form action={offerHelp.bind(null, requestId)} className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">
                Mensaje para el autor (opcional)
                <textarea
                    name="message"
                    rows={3}
                    maxLength={500}
                    placeholder="Cuéntale por qué puedes ayudarle y tu disponibilidad..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
            </label>
            <SubmitButton
                pendingLabel="Enviando…"
                className={buttonClass('cta', 'md', 'w-full !py-3')}
            >
                {again ? 'Volver a ofrecerme' : 'Ofrecer ayuda'}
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
    const requesterDetail = [
        requester.university?.acronym || requester.university?.name || requester.universityOrArea,
        requester.ratingCount > 0 ? `${formatRating(requester.ratingAvg)} de valoración` : 'Nuevo miembro',
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <div className="space-y-6">
            {reported === '1' && (
                <Alert variant="success">
                    Denuncia enviada. El equipo de moderación la revisará. Gracias por ayudar a cuidar la comunidad.
                </Alert>
            )}
            {removedByModeration && (
                <Alert variant="blocked">Esta petición ha sido retirada por el equipo de moderación.</Alert>
            )}
            {created === '1' && (
                <Alert variant="success">
                    Petición publicada. Te avisaremos cuando alguien se ofrezca.
                </Alert>
            )}
            {offered === '1' && (
                <Alert variant="success">
                    Oferta enviada. El autor recibirá una notificación.
                </Alert>
            )}
            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            <DetailHero
                backHref="/?tab=requests"
                backLabel="Volver a «Busco ayuda»"
                title={helpRequest.title}
                chips={
                    <>
                        <HeroChip solid icon={HandHelping}>
                            Busco ayuda
                        </HeroChip>
                        <HeroChip icon={categoryIcon(helpRequest.category)}>{helpRequest.category}</HeroChip>
                        <HeroChip>
                            <ModalityLabel modality={helpRequest.modality} />
                        </HeroChip>
                        <StatusBadge badge={statusBadge} />
                    </>
                }
                facts={<HeroFact icon={CalendarDays}>Publicada el {dateFormatter.format(helpRequest.createdAt)}</HeroFact>}
                person={{
                    id: requester.id,
                    name: requester.name,
                    detail: requesterDetail,
                    isMe: isOwner,
                }}
                action={
                    <div className="space-y-4">
                        <HoursPrice label="Ofrece" hours={helpRequest.hoursOffered} />
                        <p className="text-xs leading-relaxed text-slate-600">
                            Se reservan del saldo del autor cuando elige ayudante y se pagan al confirmar el servicio.
                        </p>

                        {isParticipant && activeExchange && (
                            <Link
                                href={`/exchanges/${activeExchange.id}`}
                                className={buttonClass('cta', 'md', 'w-full !py-3')}
                            >
                                Ir al intercambio →
                            </Link>
                        )}

                        {!currentUser ? (
                            isOpen && (
                                <Link
                                    href="/login"
                                    className={buttonClass('cta', 'md', 'w-full !py-3')}
                                >
                                    Inicia sesión para ofrecer ayuda
                                </Link>
                            )
                        ) : isOwner ? (
                            isOpen && (
                                <form action={closeHelpRequest.bind(null, helpRequest.id)} className="pt-3 border-t border-line">
                                    <ConfirmButton
                                        className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold"
                                        question="¿Cerrar la petición? Dejará de aparecer en el tablón y no admitirá más ofertas. No se puede reabrir."
                                        confirmLabel="Sí, cerrar"
                                        pendingLabel="Cerrando…"
                                    >
                                        <Lock aria-hidden="true" className="mr-1.5 inline size-4 -mt-0.5" />
                                        Cerrar petición
                                    </ConfirmButton>
                                    <p className="text-xs text-slate-600 mt-2">
                                        Dejará de aparecer en el tablón y no admitirá más ofertas.
                                    </p>
                                </form>
                            )
                        ) : myOffer && myOffer.status !== HelpOfferStatus.WITHDRAWN ? (
                            <div className="space-y-3 pt-3 border-t border-line">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-600">Tu oferta:</span>
                                    <StatusBadge badge={HELP_OFFER_STATUS_BADGES[myOffer.status]} size="sm" />
                                </div>
                                {myOffer.status === HelpOfferStatus.PENDING &&
                                    (isOpen ? (
                                        <form action={withdrawOffer.bind(null, myOffer.id)}>
                                            <ConfirmButton
                                                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold"
                                                question="¿Retirar tu oferta? El autor dejará de verla entre las propuestas."
                                                confirmLabel="Sí, retirar"
                                                pendingLabel="Retirando…"
                                            >
                                                Retirar mi oferta
                                            </ConfirmButton>
                                        </form>
                                    ) : (
                                        <p className="text-xs text-slate-600">
                                            {helpRequest.status === HelpRequestStatus.MATCHED
                                                ? 'El autor ha elegido a otra persona por ahora.'
                                                : 'La petición se ha cerrado.'}
                                        </p>
                                    ))}
                            </div>
                        ) : isOpen ? (
                            <div className="pt-3 border-t border-line">
                                <OfferForm requestId={helpRequest.id} again={Boolean(myOffer)} />
                            </div>
                        ) : (
                            !isParticipant && (
                                <p className="text-xs text-slate-600 pt-3 border-t border-line">
                                    Esta petición ya no admite ofertas.
                                </p>
                            )
                        )}

                        {currentUser && !isOwner && !removedByModeration && (
                            <div className="pt-3 border-t border-line">
                                <ReportButton
                                    targetType="helpRequest"
                                    targetId={helpRequest.id}
                                    alreadyReported={myReports > 0}
                                />
                            </div>
                        )}
                    </div>
                }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="space-y-8 rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8 lg:self-start">
                    <section>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">Qué necesita</h2>
                        <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-slate-700">
                            {helpRequest.description}
                        </p>
                    </section>

                    {/* Lista de ofertas: completa para el autor */}
                    {isOwner && (
                        <div className="space-y-4 border-t border-line pt-8">
                            <h2 className="text-lg font-bold tracking-tight text-ink">
                                Personas que se ofrecen ({visibleOffers.length})
                            </h2>

                            {isOpen && pendingOffersCount > 0 && !hasEnoughHours && (
                                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                                    Ahora mismo no tienes {formatHours(helpRequest.hoursOffered)} disponibles: no
                                    podrás aceptar ninguna oferta hasta recuperar saldo.
                                </div>
                            )}

                            {visibleOffers.length === 0 ? (
                                <p className="text-sm text-slate-600">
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
                                                    <div className="flex min-w-0 items-start gap-3">
                                                        <Avatar name={offer.helper.name} />
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/users/${offer.helper.id}`}
                                                                className="tap-area text-sm font-semibold text-slate-800 hover:text-brand-600"
                                                            >
                                                                {offer.helper.name}
                                                            </Link>
                                                            <p className="text-xs text-slate-600">
                                                                <Rating average={offer.helper.ratingAvg} count={offer.helper.ratingCount} />
                                                                {offer.helper.university &&
                                                                    ` · ${offer.helper.university.acronym || offer.helper.university.name}`}
                                                            </p>
                                                            {badgesByUser.get(offer.helper.id)?.some((b) => b.earned) && (
                                                                <div className="mt-1">
                                                                    <BadgeIcons badges={badgesByUser.get(offer.helper.id) ?? []} uid={offer.id} withNames />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <StatusBadge badge={badge} size="sm" />
                                                        {canAccept && (
                                                            <form action={acceptOffer.bind(null, offer.id)}>
                                                                <SubmitButton
                                                                    pendingLabel="Aceptando…"
                                                                    className={buttonClass('success', 'sm')}
                                                                >
                                                                    Aceptar ({formatHours(helpRequest.hoursOffered)})
                                                                </SubmitButton>
                                                            </form>
                                                        )}
                                                    </div>
                                                </div>
                                                {offer.message && (
                                                    <p className="text-sm text-slate-600 bg-canvas rounded-xl p-3 whitespace-pre-line">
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

                <aside className="lg:sticky lg:top-24 lg:self-start">
                    <PersonCard
                        heading="Publicado por"
                        person={requester}
                        badges={badgesByUser.get(requester.id) ?? []}
                        uid="requester"
                    />
                </aside>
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
        <PageShell width="list">
            <Suspense fallback={<HeroDetailSkeleton label="Cargando la petición…" />}>
                <HelpRequestDetail params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}
