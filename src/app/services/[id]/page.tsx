import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/utils/supabase/server';
import { ExchangeStatus, ServiceStatus } from '@prisma/client';
import { Ban, CirclePause, Clock, Handshake, Pause, Pencil, Play } from 'lucide-react';
import PageShell from '@/components/PageShell';
import DetailHero, { HeroChip, HeroFact, HoursPrice } from '@/components/DetailHero';
import PersonCard from '@/components/PersonCard';
import RelatedServices from '@/components/RelatedServices';
import ReputationSummary from '@/components/ReputationSummary';
import ReviewItem from '@/components/ReviewItem';
import { getUserBadges } from '@/lib/badges';
import { categoryIcon } from '@/lib/category-icons';
import ReportButton from '@/components/ReportButton';
import { toggleServiceStatus, requestExchange } from './actions';
import Alert from '@/components/Alert';
import { formatHours, formatHoursLong, formatRating } from '@/lib/format';
import StickyActionBar from '@/components/StickyActionBar';
import SubmitButton from '@/components/SubmitButton';
import HoursExplainer from '@/components/HoursExplainer';
import { HeroDetailSkeleton } from '@/components/Skeletons';
import ModalityLabel from '@/components/ModalityLabel';
import { buttonClass } from '@/components/ui/button';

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

    const [currentUser, providerBadges, completedCount] = await Promise.all([
        authUser
            ? prisma.user.findUnique({
                where: { id: authUser.id },
                select: { id: true, availableHours: true },
            })
            : Promise.resolve(null),
        getUserBadges(service.providerId),
        prisma.exchange.count({ where: { serviceId: service.id, status: ExchangeStatus.COMPLETED } }),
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

    // Barra fija «Solicitar» en móvil (Hito 5, S-01): al leer la descripción la
    // tarjeta de acción ya no está a la vista; la barra lleva a ella, donde se
    // explica qué pasa con las horas antes de comprometerse.
    const showStickyBar = !isOwner && (!currentUser || (isActive && hasEnoughHours));

    const { provider } = service;
    const affiliation = provider.university?.acronym || provider.university?.name || provider.universityOrArea;
    const providerDetail = [
        affiliation,
        provider.ratingCount > 0 ? `${formatRating(provider.ratingAvg)} de valoración` : 'Nuevo miembro',
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <div className="space-y-6">
            {created === '1' && (
                <Alert variant="success">
                    Servicio publicado. Ya aparece en el catálogo; te avisaremos cuando alguien lo solicite.
                </Alert>
            )}
            {updated === '1' && (
                <Alert variant="success">Los cambios del servicio se han guardado correctamente.</Alert>
            )}
            {reported === '1' && (
                <Alert variant="success">
                    Denuncia enviada. El equipo de moderación la revisará. Gracias por ayudar a cuidar la comunidad.
                </Alert>
            )}
            {error && <Alert variant="error">{error}</Alert>}
            {isBlocked && (
                <Alert variant="blocked">
                    Este servicio ha sido retirado por el equipo de moderación y no admite nuevas solicitudes.
                    {isOwner && ' Si crees que es un error, contacta con la administración.'}
                </Alert>
            )}

            <DetailHero
                backHref="/"
                backLabel="Volver al catálogo"
                title={service.title}
                chips={
                    <>
                        <HeroChip solid icon={categoryIcon(service.category)}>
                            {service.category}
                        </HeroChip>
                        <HeroChip>
                            <ModalityLabel modality={service.modality} />
                        </HeroChip>
                        {isOwner && isActive && <HeroChip>Tu anuncio · Activo</HeroChip>}
                        {service.status === ServiceStatus.PAUSED && <HeroChip icon={CirclePause}>Pausado</HeroChip>}
                        {isBlocked && <HeroChip icon={Ban}>Retirado por moderación</HeroChip>}
                    </>
                }
                facts={
                    <>
                        <HeroFact icon={Clock}>
                            Duración: <strong>{formatHoursLong(service.hoursCost)}</strong>
                        </HeroFact>
                        {completedCount > 0 && (
                            <HeroFact icon={Handshake}>
                                {completedCount} {completedCount === 1 ? 'intercambio completado' : 'intercambios completados'}
                            </HeroFact>
                        )}
                    </>
                }
                person={{ id: provider.id, name: provider.name, detail: providerDetail, isMe: isOwner }}
                actionId="solicitar"
                action={
                    <>
                        <HoursPrice label="Coste del servicio" hours={service.hoursCost} />
                        {isOwner ? (
                            <div className="mt-4 space-y-2.5">
                                <p className="rounded-xl bg-canvas px-3 py-2 text-sm text-slate-600">
                                    Este servicio es tuyo. Ganas {formatHours(service.hoursCost)} por intercambio.
                                </p>
                                <Link href={`/services/${service.id}/edit`} className={buttonClass('cta', 'md', 'w-full !py-3')}>
                                    <Pencil aria-hidden="true" className="size-4 shrink-0" />
                                    Editar anuncio
                                </Link>
                                {!isBlocked && (
                                    <form action={toggleAction}>
                                        <SubmitButton
                                            pendingLabel="Guardando…"
                                            className={buttonClass(isActive ? 'secondary' : 'success', 'md', 'w-full !py-3')}
                                        >
                                            {isActive ? (
                                                <Pause aria-hidden="true" className="size-4 shrink-0" />
                                            ) : (
                                                <Play aria-hidden="true" className="size-4 shrink-0" />
                                            )}
                                            {isActive ? 'Pausar anuncio' : 'Reactivar anuncio'}
                                        </SubmitButton>
                                    </form>
                                )}
                            </div>
                        ) : !currentUser ? (
                            <Link href="/login" className={buttonClass('cta', 'md', 'mt-4 w-full !py-3')}>
                                Inicia sesión para solicitar
                            </Link>
                        ) : (
                            <div className="mt-4 space-y-3">
                                <dl className="space-y-1.5 text-sm">
                                    <div className="flex items-center justify-between gap-2">
                                        <dt className="text-slate-600">Tienes ahora</dt>
                                        <dd className="font-bold">{formatHours(currentUser.availableHours)}</dd>
                                    </div>
                                    {isActive && hasEnoughHours && (
                                        <div className="flex items-center justify-between gap-2">
                                            <dt className="text-slate-600">Te quedarían</dt>
                                            <dd className="font-bold">{formatHours(currentUser.availableHours - service.hoursCost)}</dd>
                                        </div>
                                    )}
                                </dl>

                                {!isActive ? (
                                    <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
                                        {isBlocked
                                            ? 'Este servicio no está disponible.'
                                            : 'El autor ha pausado este servicio temporalmente.'}
                                    </p>
                                ) : hasEnoughHours ? (
                                    <form action={requestExchange.bind(null, service.id)}>
                                        <SubmitButton
                                            pendingLabel="Enviando solicitud…"
                                            className={buttonClass('cta', 'md', 'w-full !py-3')}
                                        >
                                            Solicitar intercambio ({formatHours(service.hoursCost)})
                                        </SubmitButton>
                                        {/* Qué pasa con las horas, justo antes de comprometerse (Hito 5, S-02) */}
                                        <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                                            Reservaremos {formatHours(service.hoursCost)} de tu saldo. Solo se pagan cuando
                                            confirmes que el servicio se ha hecho; si se cancela, vuelven a ti.{' '}
                                            <HoursExplainer id="service" label="¿Cómo funciona?" />
                                        </p>
                                    </form>
                                ) : (
                                    <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                                        No tienes horas suficientes. Publica un servicio para ganar más tiempo.
                                    </p>
                                )}
                                <ReportButton
                                    targetType="service"
                                    targetId={service.id}
                                    alreadyReported={alreadyReported}
                                />
                            </div>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="space-y-8 rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
                    <section>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">Descripción del servicio</h2>
                        <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-slate-700">
                            {service.description}
                        </p>
                    </section>

                    <section className="space-y-4">
                        <h2 className="text-lg font-bold tracking-tight text-ink">
                            Valoraciones de {provider.name} ({provider.ratingCount})
                        </h2>
                        <ReputationSummary providerId={provider.id} ratingCount={provider.ratingCount} signedIn={Boolean(currentUser)} />
                        {provider.reviewsReceived.length === 0 ? (
                            <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                                Este miembro aún no tiene valoraciones.
                            </p>
                        ) : (
                            <ul className="space-y-3">
                                {provider.reviewsReceived.map((review) => (
                                    <ReviewItem key={review.id} review={review} />
                                ))}
                            </ul>
                        )}
                    </section>
                </div>

                <aside className="lg:sticky lg:top-24 lg:self-start">
                    <PersonCard heading="Ofrecido por" person={provider} badges={providerBadges} uid="provider" />
                </aside>
            </div>

            {/* Va al final, así que al llegar no desplaza nada de lo anterior */}
            <Suspense fallback={<div className="min-h-72" />}>
                <RelatedServices serviceId={service.id} category={service.category} viewerId={currentUser?.id} />
            </Suspense>

            {showStickyBar && (
                <StickyActionBar
                    targetId="solicitar"
                    className={`lg:hidden fixed inset-x-0 z-20 border-t border-line bg-white/95 backdrop-blur px-4 py-3 ${currentUser
                        ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))]'
                        : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
                        }`}
                >
                    <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
                        <div className="min-w-0 text-sm leading-tight">
                            <p className="font-bold text-brand-700">{formatHoursLong(service.hoursCost)}</p>
                            <p className="text-xs text-slate-600 truncate">
                                {currentUser
                                    ? `Tu saldo: ${formatHours(currentUser.availableHours)}`
                                    : 'Necesitas una cuenta'}
                            </p>
                        </div>
                        {currentUser ? (
                            <a
                                href="#solicitar"
                                className={buttonClass('primary', 'md', 'shrink-0')}
                            >
                                Solicitar
                            </a>
                        ) : (
                            <Link
                                href="/login"
                                className={buttonClass('primary', 'md', 'shrink-0')}
                            >
                                Inicia sesión para solicitar
                            </Link>
                        )}
                    </div>
                </StickyActionBar>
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
        <PageShell width="list">
            <Suspense fallback={<HeroDetailSkeleton label="Cargando la ficha del servicio…" />}>
                <ServiceDetailContent params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}