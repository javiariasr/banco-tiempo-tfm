import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { HelpRequestStatus, ServiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import { Building2, CalendarDays, Clock, GraduationCap, Pencil, Star } from 'lucide-react';
import DetailHero, { HeroFact } from '@/components/DetailHero';
import ReviewItem from '@/components/ReviewItem';
import Avatar from '@/components/ui/Avatar';
import Chip from '@/components/ui/Chip';
import { buttonClass } from '@/components/ui/button';
import ServiceCard, { CARD_CLASS } from '@/app/_marketplace/ServiceCard';
import PageShell from '@/components/PageShell';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { getUserBadges } from '@/lib/badges';
import BadgeList from '@/components/BadgeList';
import { formatHours, formatRating } from '@/lib/format';
import { HeroDetailSkeleton } from '@/components/Skeletons';
import { getTransferEligibility } from '@/lib/peer-transfer';
import TransferHoursPanel from './TransferHoursPanel';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';

const SECTION = 'rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8';

async function PublicProfileContent({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    await connection();
    const { id } = await params;

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    const user = await prisma.user.findUnique({
        where: { id },
        select: {
            id: true,
            name: true,
            bio: true,
            universityOrArea: true,
            ratingAvg: true,
            ratingCount: true,
            createdAt: true,
            isAnonymized: true,
            availableTodayUntil: true,
            university: {
                select: {
                    name: true,
                    acronym: true,
                },
            },
            campusCenter: {
                select: {
                    name: true,
                    municipality: true,
                },
            },
            servicesOffered: {
                where: { status: ServiceStatus.ACTIVE },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    category: true,
                    hoursCost: true,
                    modality: true,
                },
                orderBy: { createdAt: 'desc' },
            },
            helpRequests: {
                where: { status: HelpRequestStatus.OPEN },
                select: { id: true, title: true, category: true, hoursOffered: true },
                orderBy: { createdAt: 'desc' },
            },
            reviewsReceived: {
                select: {
                    id: true,
                    rating: true,
                    comment: true,
                    createdAt: true,
                    author: {
                        select: {
                            id: true,
                            name: true,
                        },
                    },
                    exchange: {
                        select: {
                            ...exchangeOriginSelect,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            },
        },
    });

    if (!user) {
        notFound();
    }

    // Cuenta borrada por su titular (Hito 6.4): no se muestra nada de su perfil
    if (user.isAnonymized) {
        return (
            <section className="bg-white rounded-2xl border border-line p-6 sm:p-8 shadow-card space-y-2 text-center">
                <h1 className="text-2xl font-bold text-slate-900">Usuario eliminado</h1>
                <p className="text-sm text-slate-600">
                    Esta persona ha borrado su cuenta de ChronoShare y su perfil ya no está disponible.
                </p>
                <Link href="/" className="tap inline-block text-sm font-medium text-brand-700 hover:underline">
                    Volver al catálogo
                </Link>
            </section>
        );
    }

    const isOwnProfile = authUser?.id === user.id;
    // Transferir horas (Hito 7.6): solo con sesión y en el perfil de otra persona
    const [badges, transfer] = await Promise.all([
        getUserBadges(user.id),
        authUser && !isOwnProfile ? getTransferEligibility(authUser.id) : Promise.resolve(null),
    ]);

    const memberSince = new Intl.DateTimeFormat('es-ES', {
        month: 'long',
        year: 'numeric',
    }).format(new Date(user.createdAt));

    const universityText = user.university
        ? user.university.acronym
            ? `${user.university.acronym} — ${user.university.name}`
            : user.university.name
        : user.universityOrArea;

    return (
        <div className="space-y-6">
            <DetailHero
                backHref="/"
                backLabel="Volver al catálogo"
                title={
                    <span className="flex items-center gap-3 sm:gap-5">
                        <Avatar name={user.name} size="lg" className="ring-2 ring-white/50 lg:size-20 lg:text-2xl" />
                        <span className="min-w-0">{user.name}</span>
                    </span>
                }
                facts={
                    <>
                        <HeroFact icon={Star}>
                            {user.ratingCount > 0 ? (
                                <>
                                    <strong>{formatRating(user.ratingAvg)}</strong> ({user.ratingCount}{' '}
                                    {user.ratingCount === 1 ? 'valoración' : 'valoraciones'})
                                </>
                            ) : (
                                'Nuevo miembro'
                            )}
                        </HeroFact>
                        {universityText && <HeroFact icon={GraduationCap}>{universityText}</HeroFact>}
                        {user.campusCenter && (
                            <HeroFact icon={Building2}>
                                {user.campusCenter.name} ({user.campusCenter.municipality})
                            </HeroFact>
                        )}
                        <HeroFact icon={CalendarDays}>Miembro desde {memberSince}</HeroFact>
                    </>
                }
                chips={user.availableTodayUntil && <AvailableTodayBadge until={user.availableTodayUntil} />}
            />

            <section className={`${SECTION} space-y-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-bold tracking-tight text-ink">Sobre {isOwnProfile ? 'ti' : user.name}</h2>
                    {isOwnProfile && (
                        <Link href="/profile" className={buttonClass('secondary')}>
                            <Pencil aria-hidden="true" className="size-4 shrink-0" />
                            Editar mi perfil
                        </Link>
                    )}
                </div>
                <p className="whitespace-pre-line break-words leading-relaxed text-slate-700">
                    {user.bio || 'Todavía no ha escrito su presentación.'}
                </p>
                {transfer && (
                    <TransferHoursPanel
                        recipientId={user.id}
                        recipientName={user.name}
                        canSend={transfer.canSend}
                        blockedReason={transfer.reason}
                        availableHours={transfer.availableHours}
                        remainingToday={transfer.remainingToday}
                    />
                )}
            </section>

            {/* Insignias verificables (solo las conseguidas, con sus pruebas) */}
            <section className={`${SECTION} space-y-4`}>
                <h2 className="text-lg font-bold tracking-tight text-ink">Insignias</h2>
                <BadgeList badges={badges} mode="public" />
            </section>

            {/* Servicios activos ofrecidos */}
            <section className="space-y-4">
                <h2 className="text-lg font-bold tracking-tight text-ink">Servicios activos ({user.servicesOffered.length})</h2>
                {user.servicesOffered.length === 0 ? (
                    <p className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                        Ahora mismo no tiene servicios activos.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {user.servicesOffered.map((service) => (
                            <ServiceCard key={service.id} service={service} />
                        ))}
                    </div>
                )}
            </section>

            {/* Peticiones abiertas en el tablón «Busco ayuda» */}
            {user.helpRequests.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-lg font-bold tracking-tight text-ink">Busca ayuda con ({user.helpRequests.length})</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {user.helpRequests.map((req) => (
                            <Link key={req.id} href={`/help-requests/${req.id}`} className={`${CARD_CLASS} gap-3`}>
                                <span className="flex flex-wrap items-center gap-1.5">
                                    <Chip tone="rose" icon={Clock}>
                                        Ofrece {formatHours(req.hoursOffered)}
                                    </Chip>
                                    <Chip tone="brand">{req.category}</Chip>
                                </span>
                                <span className="line-clamp-2 font-bold leading-snug tracking-tight text-ink group-hover:text-brand-700">
                                    {req.title}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            {/* Reseñas recibidas */}
            <section className={`${SECTION} space-y-5`}>
                <div>
                    <h2 className="text-lg font-bold tracking-tight text-ink">
                        Reseñas recibidas ({user.reviewsReceived.length})
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">Solo puede valorar quien ha completado un intercambio.</p>
                </div>
                {user.reviewsReceived.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-600">
                        Aún no ha recibido valoraciones.
                    </p>
                ) : (
                    <ul className="grid gap-3 lg:grid-cols-2">
                        {user.reviewsReceived.map((review) => (
                            <ReviewItem key={review.id} review={review} about={getExchangeTitle(review.exchange)} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

export default function PublicUserProfilePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    return (
        <PageShell width="list">
            <Suspense fallback={<HeroDetailSkeleton label="Cargando el perfil…" />}>
                <PublicProfileContent params={params} />
            </Suspense>
        </PageShell>
    );
}