import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { HelpRequestStatus, ServiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { getUserBadges } from '@/lib/badges';
import BadgeList from '@/components/BadgeList';
import { formatHours, formatRating } from '@/lib/format';
import { DetailSkeleton } from '@/components/Skeletons';
import ModalityLabel from '@/components/ModalityLabel';
import { getTransferEligibility } from '@/lib/peer-transfer';
import TransferHoursPanel from './TransferHoursPanel';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';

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
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-2 text-center">
                <h1 className="text-2xl font-bold text-slate-900">Usuario eliminado</h1>
                <p className="text-sm text-slate-600">
                    Esta persona ha borrado su cuenta de ChronoShare y su perfil ya no está disponible.
                </p>
                <Link href="/" className="tap inline-block text-sm font-medium text-indigo-700 hover:underline">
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
        <div className="space-y-8">
            {/* Tarjeta principal de identidad universitaria */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                                {user.name}
                            </h1>
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                {user.ratingCount > 0
                                    ? `⭐ ${formatRating(user.ratingAvg)} (${user.ratingCount} ${user.ratingCount === 1 ? 'valoración' : 'valoraciones'})`
                                    : '🌱 Nuevo miembro'}
                            </span>
                        </div>

                        <p className="text-xs text-slate-500">
                            Miembro desde {memberSince}
                        </p>

                        {user.availableTodayUntil && <AvailableTodayBadge until={user.availableTodayUntil} />}

                        {(universityText || user.campusCenter) && (
                            <div className="pt-1 space-y-1 text-sm text-slate-700">
                                {universityText && (
                                    <p className="font-medium">🎓 {universityText}</p>
                                )}
                                {user.campusCenter && (
                                    <p className="text-xs text-slate-500">
                                        🏛️ {user.campusCenter.name} ({user.campusCenter.municipality})
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {isOwnProfile && (
                        <Link
                            href="/profile"
                            className="tap shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                            ✏️ Editar mi perfil
                        </Link>
                    )}
                </div>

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

                {user.bio ? (
                    <div className="pt-4 border-t border-slate-100">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                            Sobre mí
                        </h2>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {user.bio}
                        </p>
                    </div>
                ) : (
                    <div className="pt-4 border-t border-slate-100">
                        <p className="text-xs text-slate-500 italic">
                            Este usuario aún no ha añadido una biografía.
                        </p>
                    </div>
                )}
            </section>

            {/* Insignias verificables (solo las conseguidas, con sus pruebas) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-4">
                <h2 className="text-lg font-bold text-slate-900">🏅 Insignias</h2>
                <BadgeList badges={badges} mode="public" />
            </section>

            {/* Servicios activos ofrecidos */}
            <section className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">
                        Servicios activos ({user.servicesOffered.length})
                    </h2>
                </div>

                {user.servicesOffered.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                        <p className="text-sm text-slate-500">
                            Actualmente no tiene servicios activos publicados.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {user.servicesOffered.map((service) => (
                            <div
                                key={service.id}
                                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
                            >
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
                                            {service.category}
                                        </span>
                                        <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                                            <ModalityLabel modality={service.modality} />
                                        </span>
                                    </div>
                                    <h3 className="text-base font-bold text-slate-900 line-clamp-2">
                                        {service.title}
                                    </h3>
                                    <p className="text-sm text-slate-600 line-clamp-2">
                                        {service.description}
                                    </p>
                                </div>

                                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                                    <span className="text-sm font-bold text-indigo-600">
                                        ⏱️ {formatHours(service.hoursCost)}
                                    </span>
                                    <Link
                                        href={`/services/${service.id}`}
                                        className="tap bg-slate-900 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-indigo-600 transition"
                                    >
                                        Ver detalle
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Peticiones abiertas en el tablón «Busco ayuda» */}
            {user.helpRequests.length > 0 && (
                <section className="space-y-4">
                    <h2 className="text-lg font-bold text-slate-900">
                        Busca ayuda con ({user.helpRequests.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {user.helpRequests.map((req) => (
                            <Link
                                key={req.id}
                                href={`/help-requests/${req.id}`}
                                className="bg-white rounded-2xl border border-rose-100 p-5 shadow-2xs hover:shadow-md transition flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0">
                                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700">
                                        🙋 {req.category}
                                    </span>
                                    <p className="text-sm font-bold text-slate-900 mt-2 truncate">{req.title}</p>
                                </div>
                                <span className="shrink-0 text-sm font-semibold text-rose-600">
                                    {formatHours(req.hoursOffered)}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            {/* Reseñas recibidas */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">
                            Reseñas recibidas ({user.reviewsReceived.length})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Valoraciones verificadas tras completar intercambios en ChronoShare.
                        </p>
                    </div>
                </div>

                {user.reviewsReceived.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl">
                        <p className="text-sm text-slate-500">
                            Aún no ha recibido valoraciones de otros estudiantes.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {user.reviewsReceived.map((review) => {
                            const reviewDate = new Intl.DateTimeFormat('es-ES', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                            }).format(new Date(review.createdAt));

                            return (
                                <div key={review.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Link
                                                href={`/users/${review.author.id}`}
                                                className="tap-area text-sm font-semibold text-slate-800 hover:text-indigo-600 transition"
                                            >
                                                {review.author.name}
                                            </Link>
                                            <span className="text-xs font-semibold text-amber-700">
                                                {'⭐'.repeat(review.rating)} ({review.rating}/5)
                                            </span>
                                        </div>
                                        <span className="text-xs text-slate-500">{reviewDate}</span>
                                    </div>

                                    <p className="text-xs text-indigo-600 font-medium">
                                        Servicio: {getExchangeTitle(review.exchange)}
                                    </p>

                                    {review.comment && (
                                        <p className="text-sm text-slate-700 leading-relaxed">
                                            “{review.comment}”
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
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
        <PageShell width="detail" className="space-y-6">
            <div>
                <Link href="/" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al Marketplace
                </Link>
            </div>

            <Suspense fallback={<DetailSkeleton label="Cargando el perfil…" />}>
                <PublicProfileContent params={params} />
            </Suspense>
        </PageShell>
    );
}