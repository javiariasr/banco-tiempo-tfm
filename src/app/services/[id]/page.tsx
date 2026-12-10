import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import { ServiceStatus } from '@prisma/client';
import PageShell from '@/components/PageShell';
import ReputationSummary from '@/components/ReputationSummary';
import BadgeIcons from '@/components/BadgeIcons';
import { getUserBadges } from '@/lib/badges';
import ReportButton from '@/components/ReportButton';
import { toggleServiceStatus, requestExchange } from './actions';
import Alert from '@/components/Alert';
import { formatHours, formatHoursLong, formatRating } from '@/lib/format';
import SubmitButton from '@/components/SubmitButton';
import HoursExplainer from '@/components/HoursExplainer';
import { DetailSkeleton } from '@/components/Skeletons';
import ModalityLabel from '@/components/ModalityLabel';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';

async function ServiceDetailContent({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ created?: string; updated?: string; reported?: string; error?: string }>;
}) {
    await connection();
    const { id } = await params;
    const { created, updated, reported, error } = await searchParams;

    const service = await prisma.service.findUnique({
        where: { id },
        include: {
            provider: {
                include: {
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
                    reviewsReceived: {
                        include: {
                            author: { select: { id: true, name: true } },
                        },
                        orderBy: { createdAt: 'desc' },
                        take: 5,
                    },
                },
            },
        },
    });

    if (!service) {
        notFound();
    }

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    const [currentUser, providerBadges] = await Promise.all([
        authUser
            ? prisma.user.findUnique({
                where: { id: authUser.id },
                select: { id: true, availableHours: true },
            })
            : Promise.resolve(null),
        getUserBadges(service.providerId),
    ]);

    const alreadyReported =
        currentUser && currentUser.id !== service.providerId
            ? (await prisma.report.count({
                where: { reporterId: currentUser.id, serviceId: service.id },
            })) > 0
            : false;
    const isBlocked = service.status === ServiceStatus.BLOCKED;
    const isActive = service.status === ServiceStatus.ACTIVE;

    const isOwner = currentUser?.id === service.providerId;
    const hasEnoughHours = (currentUser?.availableHours ?? 0) >= service.hoursCost;

    const toggleAction = toggleServiceStatus.bind(null, service.id);

    // Barra fija «Solicitar» en móvil (Hito 5, S-01): en pantalla estrecha la tarjeta
    // de acción queda bajo la descripción; la barra lleva a ella, donde se explica
    // qué pasa con las horas antes de comprometerse.
    const showStickyBar = !isOwner && (!currentUser || (isActive && hasEnoughHours));

    return (
        <div className="space-y-6">
            <div>
                <Link href="/" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al Marketplace
                </Link>
            </div>

            {created === '1' && (
                <Alert variant="success">
                    ✓ Servicio publicado. Ya aparece en el marketplace; te avisaremos cuando alguien lo solicite.
                </Alert>
            )}

            {updated === '1' && (
                <Alert variant="success">
                    ✓ Los cambios del servicio se han guardado correctamente.
                </Alert>
            )}

            {reported === '1' && (
                <Alert variant="success">
                    ✓ Denuncia enviada. El equipo de moderación la revisará. Gracias por ayudar a cuidar la comunidad.
                </Alert>
            )}

            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            {isBlocked && (
                <div className="p-3.5 rounded-xl border text-sm bg-red-50 border-red-200 text-red-800">
                    🚫 Este servicio ha sido retirado por el equipo de moderación y no admite nuevas solicitudes.
                    {isOwner && ' Si crees que es un error, contacta con la administración.'}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Columna principal: Detalle del servicio */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
                            {service.category}
                        </span>
                        <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                            <ModalityLabel modality={service.modality} />
                        </span>
                        {service.status === ServiceStatus.PAUSED && (
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-100 text-amber-800">
                                ⏸ Pausado
                            </span>
                        )}
                        {isBlocked && (
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-red-100 text-red-800">
                                🚫 Retirado por moderación
                            </span>
                        )}
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{service.title}</h1>

                    <div className="prose prose-slate max-w-none">
                        <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
                            Descripción del servicio
                        </h2>
                        <p className="text-slate-600 whitespace-pre-line mt-2 leading-relaxed">
                            {service.description}
                        </p>
                    </div>

                    {/* Reseñas del proveedor */}
                    <div className="pt-6 border-t border-slate-100 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                            Valoraciones de {service.provider.name} ({service.provider.ratingCount})
                        </h2>

                        <ReputationSummary
                            providerId={service.provider.id}
                            ratingCount={service.provider.ratingCount}
                        />

                        {service.provider.reviewsReceived.length === 0 ? (
                            <p className="text-sm text-slate-500">
                                Este miembro aún no tiene valoraciones registradas.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {service.provider.reviewsReceived.map((review) => (
                                    <div
                                        key={review.id}
                                        className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1"
                                    >
                                        <div className="flex items-center justify-between text-xs">
                                            <Link
                                                href={`/users/${review.author.id}`}
                                                className="tap-area font-semibold text-slate-800 hover:text-indigo-600 transition"
                                            >
                                                {review.author.name}
                                            </Link>
                                            <span className="text-amber-700 font-medium">{'⭐'.repeat(review.rating)}</span>
                                        </div>
                                        {review.comment && (
                                            <p className="text-sm text-slate-600">{review.comment}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Columna lateral: Tarjeta de acción y perfil */}
                <div className="space-y-6">
                    <div id="solicitar" className="scroll-mt-20 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
                        <div className="flex items-baseline justify-between">
                            <span className="text-sm text-slate-500">Coste del servicio</span>
                            <span className="text-2xl font-bold text-indigo-600">
                                {formatHoursLong(service.hoursCost)}
                            </span>
                        </div>

                        {isOwner ? (
                            <div className="space-y-2.5 pt-2 border-t border-slate-100">
                                <p className="text-xs text-slate-500">Este servicio es tuyo.</p>
                                <Link
                                    href={`/services/${service.id}/edit`}
                                    className="tap block w-full text-center py-2.5 px-4 rounded-lg text-sm font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition"
                                >
                                    ✏️ Editar anuncio
                                </Link>
                                {!isBlocked && (
                                <form action={toggleAction}>
                                    <SubmitButton
                                        pendingLabel="Guardando…"
                                        className={`tap w-full py-2.5 px-4 rounded-lg text-sm font-medium transition cursor-pointer ${service.status === ServiceStatus.ACTIVE
                                            ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                                            }`}
                                    >
                                        {service.status === ServiceStatus.ACTIVE
                                            ? '⏸ Pausar anuncio'
                                            : '▶ Reactivar anuncio'}
                                    </SubmitButton>
                                </form>
                                )}
                            </div>
                        ) : !currentUser ? (
                            <Link
                                href="/login"
                                className="tap block w-full text-center bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                            >
                                Inicia sesión para solicitar
                            </Link>
                        ) : (
                            <div className="space-y-3 pt-2 border-t border-slate-100">
                                <div className="text-xs text-slate-500 flex justify-between">
                                    <span>Tu saldo disponible:</span>
                                    <span className="font-semibold text-slate-800">
                                        {formatHours(currentUser.availableHours)}
                                    </span>
                                </div>

                                {!isActive ? (
                                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                                        {isBlocked
                                            ? 'Este servicio no está disponible.'
                                            : 'El autor ha pausado este servicio temporalmente.'}
                                    </div>
                                ) : hasEnoughHours ? (
                                    <form action={requestExchange.bind(null, service.id)}>
                                        <SubmitButton
                                            pendingLabel="Enviando solicitud…"
                                            className="tap w-full bg-indigo-600 text-white py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
                                        >
                                            Solicitar intercambio ({formatHours(service.hoursCost)})
                                        </SubmitButton>
                                        {/* Qué pasa con las horas, justo antes de comprometerse (Hito 5, S-02) */}
                                        <p className="mt-2 text-xs text-slate-600">
                                            Reservaremos {formatHours(service.hoursCost)} de tu saldo. Solo se pagan cuando
                                            confirmes que el servicio se ha hecho; si se cancela, vuelven a ti.{' '}
                                            <HoursExplainer id="service" label="¿Cómo funciona?" />
                                        </p>
                                    </form>
                                ) : (
                                    <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-xs text-red-700">
                                        No tienes horas suficientes. Publica un servicio para ganar más tiempo.
                                    </div>
                                )}
                                <ReportButton
                                    targetType="service"
                                    targetId={service.id}
                                    alreadyReported={alreadyReported}
                                />
                            </div>
                        )}
                    </div>

                    {/* Ficha del proveedor */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
                        <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Ofrecido por
                        </h2>
                        <div className="space-y-1.5">
                            <Link
                                href={`/users/${service.provider.id}`}
                                className="tap-area font-bold text-slate-900 hover:text-indigo-600 transition inline-block"
                            >
                                {service.provider.name}
                            </Link>
                            {service.provider.availableTodayUntil && (
                                <div>
                                    <AvailableTodayBadge until={service.provider.availableTodayUntil} size="xs" />
                                </div>
                            )}

                            {service.provider.university ? (
                                <div className="space-y-1 pt-0.5">
                                    <p className="text-xs font-medium text-indigo-700 flex items-start gap-1.5">
                                        <span>🎓</span>
                                        <span>
                                            {service.provider.university.name}
                                            {service.provider.university.acronym
                                                ? ` (${service.provider.university.acronym})`
                                                : ''}
                                        </span>
                                    </p>
                                    {service.provider.campusCenter && (
                                        <p className="text-xs text-slate-500 flex items-start gap-1.5">
                                            <span>🏛️</span>
                                            <span>
                                                {service.provider.campusCenter.name} ({service.provider.campusCenter.municipality})
                                            </span>
                                        </p>
                                    )}
                                </div>
                            ) : (
                                service.provider.universityOrArea && (
                                    <p className="text-xs text-slate-500">
                                        📍 {service.provider.universityOrArea}
                                    </p>
                                )
                            )}

                            <p className="text-xs text-slate-600 pt-1">
                                {service.provider.ratingCount > 0
                                    ? `⭐ ${formatRating(service.provider.ratingAvg)} (${service.provider.ratingCount} valoraciones)`
                                    : 'Sin valoraciones todavía'}
                            </p>
                            {providerBadges.some((b) => b.earned) && (
                                <div className="pt-1">
                                    <BadgeIcons badges={providerBadges} uid="provider" withNames />
                                </div>
                            )}
                        </div>
                        {service.provider.bio && (
                            <p className="text-xs text-slate-600 pt-2 border-t border-slate-100 leading-relaxed">
                                {service.provider.bio}
                            </p>
                        )}
                        <div className="pt-2 border-t border-slate-100">
                            <Link
                                href={`/users/${service.provider.id}`}
                                className="tap text-xs font-semibold text-indigo-600 hover:underline"
                            >
                                Ver perfil completo y reseñas →
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
            {showStickyBar && (
                <div
                    id="sticky-action-bar"
                    className={`lg:hidden fixed inset-x-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 ${currentUser
                        ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))]'
                        : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
                        }`}
                >
                    <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
                        <div className="min-w-0 text-sm leading-tight">
                            <p className="font-bold text-indigo-700">{formatHoursLong(service.hoursCost)}</p>
                            <p className="text-xs text-slate-600 truncate">
                                {currentUser
                                    ? `Tu saldo: ${formatHours(currentUser.availableHours)}`
                                    : 'Necesitas una cuenta'}
                            </p>
                        </div>
                        {currentUser ? (
                            <a
                                href="#solicitar"
                                className="tap inline-flex shrink-0 items-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                            >
                                Solicitar
                            </a>
                        ) : (
                            <Link
                                href="/login"
                                className="tap inline-flex shrink-0 items-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                            >
                                Inicia sesión para solicitar
                            </Link>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function ServiceDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ created?: string; updated?: string; reported?: string; error?: string }>;
}) {
    return (
        <PageShell width="detail">
            <Suspense fallback={<DetailSkeleton label="Cargando la ficha del servicio…" />}>
                <ServiceDetailContent params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}