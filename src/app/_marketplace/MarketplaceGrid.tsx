/**
 * Catálogo del marketplace (servicios, «Busco ayuda» y talleres) con sus
 * filtros. Lo comparten la portada con sesión (app/page.tsx) y la de
 * visitantes (app/inicio-visitante/page.tsx) (Hito 5, M-01).
 * La carpeta empieza por «_»: es privada y no crea ninguna ruta.
 */
import Link from 'next/link';
import { HandHelping, Lightbulb, Users } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  HelpOfferStatus,
  HelpRequestStatus,
  Prisma,
  ServiceModality,
  ServiceStatus,
  WorkshopStatus,
} from '@prisma/client';
import MarketplaceFilters from '@/components/MarketplaceFilters';
import { createClient } from '@/utils/supabase/server';
import { connection } from 'next/server';
import BadgeIcons from '@/components/BadgeIcons';
import CardHeader from '@/components/CardHeader';
import { getBadgesForUsers, type UserBadge } from '@/lib/badges';
import { formatHours, PROVIDER_CAP_MULTIPLIER } from '@/lib/workshops';
import { formatRating } from '@/lib/format';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';

type MarketplaceTab = 'offers' | 'requests' | 'workshops';

const parseTab = (tab?: string): MarketplaceTab =>
  tab === 'requests' || tab === 'workshops' ? tab : 'offers';

const workshopDateFormatter = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
});

/** Elementos por página del catálogo (Hito 5, M-05) */
const PAGE_SIZE = 12;

export type MarketplaceSearchParams = Promise<{
  q?: string;
  category?: string;
  modality?: string;
  universityId?: string;
  campusCenterId?: string;
  tab?: string;
  /** «Disponibles hoy» (Hito 7.3): solo servicios de quien lo ha activado */
  hoy?: string;
  /** Paginación acumulativa: la página N muestra los N × PAGE_SIZE primeros (Hito 5, M-05) */
  page?: string;
}>;

/** Datos públicos del autor que se muestran en las tarjetas de ambas pestañas. */
const authorCardSelect = {
  id: true,
  name: true,
  universityOrArea: true,
  ratingAvg: true,
  ratingCount: true,
  availableTodayUntil: true,
  university: { select: { name: true, acronym: true } },
} satisfies Prisma.UserSelect;

type AuthorCard = Prisma.UserGetPayload<{ select: typeof authorCardSelect }>;

function AuthorFooter({
  author,
  badges,
  cardId,
  showAvailability = false,
}: {
  author: AuthorCard;
  badges: UserBadge[];
  cardId: string;
  /** Mostrar «Disponible hoy» (solo en los servicios, Hito 7.3) */
  showAvailability?: boolean;
}) {

  const affiliationLabel = author.university
    ? author.university.acronym || author.university.name
    : author.universityOrArea;

  return (
    <div className="min-w-0">
      {/* Nombre e insignias en la misma línea y separados: las zonas táctiles
          ampliadas (tap-area) crecen en vertical y así no pisan otro control
          (Hito 5, M-07; WCAG 2.5.8). Van por encima (z-10) del enlace que
          cubre la tarjeta, para seguir abriendo el perfil (M-06). */}
      <div className="flex items-center gap-2 min-w-0">
        <Link
          href={`/users/${author.id}`}
          className="tap-area relative z-10 text-sm font-semibold text-slate-800 hover:text-indigo-600 transition truncate"
        >
          {author.name}
        </Link>
        {badges.some((b) => b.earned) && (
          <span className="relative z-10 shrink-0">
            <BadgeIcons badges={badges} uid={cardId} />
          </span>
        )}
      </div>
      {/* Metadatos en una sola línea (Hito 5, M-06) */}
      <p className="text-xs text-slate-600 truncate">
        {author.ratingCount > 0
          ? `⭐ ${formatRating(author.ratingAvg)} (${author.ratingCount})`
          : 'Nuevo miembro'}
        {affiliationLabel ? ` · ${affiliationLabel}` : ''}
      </p>
      {showAvailability && author.availableTodayUntil && (
        <p className="mt-1">
          <AvailableTodayBadge until={author.availableTodayUntil} size="xs" />
        </p>
      )}
    </div>
  );
}

function MarketplaceTabs({
  activeTab,
  params,
}: {
  activeTab: MarketplaceTab;
  params: Record<string, string | undefined>;
}) {
  // Al cambiar de pestaña se conservan los filtros activos
  const buildHref = (tab: MarketplaceTab) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (key !== 'tab' && key !== 'page' && value) query.set(key, value);
    });
    if (tab !== 'offers') query.set('tab', tab);
    const qs = query.toString();
    return qs ? `/?${qs}` : '/';
  };

  const tabs = [
    { key: 'offers', label: 'Ofertas', icon: Lightbulb },
    { key: 'requests', label: 'Busco ayuda', icon: HandHelping },
    { key: 'workshops', label: 'Talleres', icon: Users },
  ] as const;

  return (
    <div className="grid w-full grid-cols-3 rounded-xl bg-white border border-slate-200 p-1 text-xs font-semibold shadow-2xs sm:inline-flex sm:w-auto sm:text-sm">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={buildHref(tab.key)}
          aria-current={activeTab === tab.key ? 'page' : undefined}
          className={`tap flex items-center justify-center gap-1.5 text-center px-1.5 sm:px-4 py-2 rounded-lg sm:whitespace-nowrap transition ${activeTab === tab.key
            ? 'bg-indigo-600 text-white'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <tab.icon aria-hidden="true" className="size-4 shrink-0" />
          {tab.label}
        </Link>
      ))}
    </div>
  );
}

export async function MarketplaceGrid({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  await connection();
  const params = await searchParams;
  const { q, category, modality, universityId, campusCenterId } = params;
  const activeTab = parseTab(params.tab);
  const isRequestsTab = activeTab === 'requests';
  const isWorkshopsTab = activeTab === 'workshops';
  const page = Math.min(Math.max(Number.parseInt(params.page ?? '1', 10) || 1, 1), 50);
  const take = PAGE_SIZE * page;

  const activeCategory = category && category !== 'Todas' ? category : undefined;
  const activeModality =
    modality === ServiceModality.ONLINE || modality === ServiceModality.IN_PERSON
      ? modality
      : undefined;
  const activeUniversityId = universityId?.trim() || undefined;
  const activeCampusCenterId = campusCenterId?.trim() || undefined;
  const onlyAvailableToday = params.hoy === '1' && activeTab === 'offers';

  // Filtros comunes a servicios y peticiones; la afiliación se aplica al autor
  // (proveedor del servicio o solicitante de la ayuda).
  const commonWhere = {
    ...(activeCategory ? { category: activeCategory } : {}),
    ...(activeModality ? { modality: activeModality } : {}),
    ...(q
      ? {
        OR: [
          { title: { contains: q, mode: 'insensitive' as const } },
          { description: { contains: q, mode: 'insensitive' as const } },
        ],
      }
      : {}),
  };
  const authorWhere: Prisma.UserWhereInput | undefined =
    activeUniversityId || activeCampusCenterId
      ? {
        ...(activeUniversityId ? { universityId: activeUniversityId } : {}),
        ...(activeCampusCenterId ? { campusCenterId: activeCampusCenterId } : {}),
      }
      : undefined;

  const providerWhere: Prisma.UserWhereInput | undefined =
    authorWhere || onlyAvailableToday
      ? { ...authorWhere, ...(onlyAvailableToday ? { availableTodayUntil: { gt: new Date() } } : {}) }
      : undefined;
  const serviceWhere: Prisma.ServiceWhereInput = {
    status: ServiceStatus.ACTIVE,
    ...commonWhere,
    ...(providerWhere ? { provider: providerWhere } : {}),
  };
  const helpRequestWhere: Prisma.HelpRequestWhereInput = {
    status: HelpRequestStatus.OPEN,
    ...commonWhere,
    ...(authorWhere ? { requester: authorWhere } : {}),
  };
  const workshopWhere: Prisma.WorkshopWhereInput = {
    status: WorkshopStatus.OPEN,
    scheduledAt: { gt: new Date() },
    ...commonWhere,
    ...(authorWhere ? { provider: authorWhere } : {}),
  };

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  const [services, helpRequests, workshops, universities, currentUser, totalCount] = await Promise.all([
    activeTab !== 'offers'
      ? Promise.resolve([])
      : prisma.service.findMany({
        where: serviceWhere,
        include: { provider: { select: authorCardSelect } },
        orderBy: { createdAt: 'desc' },
        take,
      }),
    isRequestsTab
      ? prisma.helpRequest.findMany({
        where: helpRequestWhere,
        include: {
          requester: { select: authorCardSelect },
          _count: { select: { offers: { where: { status: HelpOfferStatus.PENDING } } } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      })
      : Promise.resolve([]),
    isWorkshopsTab
      ? prisma.workshop.findMany({
        where: workshopWhere,
        include: { provider: { select: authorCardSelect } },
        orderBy: { scheduledAt: 'asc' },
        take,
      })
      : Promise.resolve([]),
    prisma.university.findMany({
      select: {
        id: true,
        name: true,
        acronym: true,
      },
      orderBy: { name: 'asc' },
    }),
    authUser
      ? prisma.user.findUnique({
        where: { id: authUser.id },
        select: {
          universityId: true,
          campusCenterId: true,
          university: {
            select: {
              name: true,
              acronym: true,
            },
          },
          campusCenter: {
            select: {
              name: true,
            },
          },
        },
      })
      : Promise.resolve(null),
    isRequestsTab
      ? prisma.helpRequest.count({ where: helpRequestWhere })
      : isWorkshopsTab
        ? prisma.workshop.count({ where: workshopWhere })
        : prisma.service.count({ where: serviceWhere }),
  ]);

  // Insignias de todos los autores visibles, en una sola tanda de consultas
  const badgesByUser = await getBadgesForUsers([
    ...services.map((service) => service.provider.id),
    ...helpRequests.map((request) => request.requester.id),
    ...workshops.map((workshop) => workshop.provider.id),
  ]);

  const userUniversityLabel = currentUser?.university
    ? currentUser.university.acronym || currentUser.university.name
    : null;

  const userCampusCenterLabel = currentUser?.campusCenter?.name
    ? currentUser.campusCenter.name.length > 26
      ? `${currentUser.campusCenter.name.slice(0, 26)}…`
      : currentUser.campusCenter.name
    : null;

  const resultCount = isRequestsTab
    ? helpRequests.length
    : isWorkshopsTab
      ? workshops.length
      : services.length;
  const resultLabel = isRequestsTab
    ? totalCount === 1
      ? 'petición de ayuda abierta'
      : 'peticiones de ayuda abiertas'
    : isWorkshopsTab
      ? totalCount === 1
        ? 'taller con fecha próxima'
        : 'talleres con fecha próxima'
      : totalCount === 1
        ? 'servicio disponible'
        : 'servicios disponibles';
  // «Ver más»: la misma búsqueda con una página más
  const nextPageParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (key !== 'page' && value) nextPageParams.set(key, value);
  });
  nextPageParams.set('page', String(page + 1));
  const hasMore = resultCount < totalCount && page < 50;
  const tabHref = isRequestsTab ? '/?tab=requests' : isWorkshopsTab ? '/?tab=workshops' : '/';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MarketplaceTabs activeTab={activeTab} params={params} />
        {isRequestsTab && authUser && (
          <Link
            href="/help-requests/new"
            className="text-sm font-semibold text-indigo-600 hover:underline"
          >
            + Pedir ayuda
          </Link>
        )}
        {isWorkshopsTab && authUser && (
          <Link
            href="/workshops/new"
            className="text-sm font-semibold text-indigo-600 hover:underline"
          >
            + Organizar un taller
          </Link>
        )}
      </div>

      {isWorkshopsTab && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-sm text-slate-700">
          <p>
            <strong className="text-violet-950">👥 Talleres grupales:</strong> una persona enseña a varias en
            una sesión con fecha y plazas. Cada asistente paga la duración del taller. El ponente cobra como
            máximo {new Intl.NumberFormat('es-ES').format(PROVIDER_CAP_MULTIPLIER)} veces esa duración y{' '}
            <strong>el resto va al Fondo Comunitario</strong>, una bolsa común de horas de toda la comunidad.{' '}
            <Link href="/impact#fondo-comunitario" className="text-indigo-600 font-medium hover:underline">
              ¿Por qué?
            </Link>
          </p>
        </div>
      )}

      <MarketplaceFilters
        universities={universities}
        userUniversityId={currentUser?.universityId}
        userUniversityLabel={userUniversityLabel}
        userCampusCenterId={currentUser?.campusCenterId}
        userCampusCenterLabel={userCampusCenterLabel}
      />

      {/* Contador de resultados */}
      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
        <span>
          Mostrando <strong className="text-slate-700">{resultCount}</strong>
          {totalCount > resultCount ? (
            <>
              {' '}de <strong className="text-slate-700">{totalCount}</strong>
            </>
          ) : null}{' '}
          {resultLabel}
        </span>
      </div>

      {/* Listado de tarjetas */}
      {resultCount === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <p className="text-slate-500 text-base">
            {isRequestsTab
              ? 'No hay peticiones de ayuda abiertas con esos filtros.'
              : isWorkshopsTab
                ? 'No hay talleres próximos con esos filtros.'
                : onlyAvailableToday
                  ? 'Ahora mismo nadie con esos filtros ha marcado que está disponible hoy.'
                  : 'No se encontraron servicios con esos filtros.'}
          </p>
          <Link
            href={tabHref}
            className="text-indigo-600 text-sm font-medium hover:underline mt-2 inline-block"
          >
            {isRequestsTab
              ? 'Ver todas las peticiones'
              : isWorkshopsTab
                ? 'Ver todos los talleres'
                : 'Ver todos los servicios'}
          </Link>
          {isWorkshopsTab && authUser && (
            <p className="text-sm text-slate-500 mt-3">
              ¿Sabes algo que pueda interesar a varias personas?{' '}
              <Link href="/workshops/new" className="text-indigo-600 font-medium hover:underline">
                Organiza un taller
              </Link>
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isWorkshopsTab
            ? workshops.map((workshop) => {
              const seatsLeft = Math.max(0, workshop.maxParticipants - workshop.bookedCount);
              return (
                <div
                  key={workshop.id}
                  className="group relative bg-white rounded-2xl border border-violet-100 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-violet-300 transition"
                >
                  <CardHeader
                    category={workshop.category}
                    modality={workshop.modality}
                    title={workshop.title}
                    description={workshop.description}
                    href={`/workshops/${workshop.id}`}
                    price={`${formatHours(workshop.durationHours)} por persona`}
                    priceClass="bg-violet-100 text-violet-800"
                  />
                  <div className="mt-3 space-y-1 text-xs">
                    <p className="font-semibold text-slate-700 first-letter:uppercase">
                      📅 {workshopDateFormatter.format(workshop.scheduledAt)}
                    </p>
                    <p className={seatsLeft === 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                      {seatsLeft === 0
                        ? 'Completo'
                        : `${seatsLeft} de ${workshop.maxParticipants} plazas libres`}
                    </p>
                  </div>

                  <div className="pt-5 mt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <AuthorFooter
                      author={workshop.provider}
                      badges={badgesByUser.get(workshop.provider.id) ?? []}
                      cardId={workshop.id}
                    />
                    <span aria-hidden="true" className="shrink-0 text-sm font-semibold text-violet-700">
                      Ver taller →
                    </span>
                  </div>
                </div>
              );
            })
            : isRequestsTab
            ? helpRequests.map((request) => (
              <div
                key={request.id}
                className="group relative bg-white rounded-2xl border border-rose-100 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-rose-300 transition"
              >
                <CardHeader
                  category={request.category}
                  modality={request.modality}
                  title={request.title}
                  description={request.description}
                  href={`/help-requests/${request.id}`}
                  price={`Ofrece ${formatHours(request.hoursOffered)}`}
                  priceClass="bg-rose-100 text-rose-800"
                />
                <p className="text-xs text-slate-500 mt-3">
                  {request._count.offers === 0
                    ? 'Sin ofertas todavía'
                    : `${request._count.offers} ${request._count.offers === 1 ? 'persona se ha ofrecido' : 'personas se han ofrecido'}`}
                </p>

                <div className="pt-5 mt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <AuthorFooter
                    author={request.requester}
                    badges={badgesByUser.get(request.requester.id) ?? []}
                    cardId={request.id}
                  />
                  <span aria-hidden="true" className="shrink-0 text-sm font-semibold text-rose-700">
                    Ofrecerme →
                  </span>
                </div>
              </div>
            ))
            : services.map((service) => (
              <div
                key={service.id}
                className="group relative bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-indigo-300 transition"
              >
                <CardHeader
                  category={service.category}
                  modality={service.modality}
                  title={service.title}
                  description={service.description}
                  href={`/services/${service.id}`}
                  price={formatHours(service.hoursCost)}
                  priceClass="bg-slate-900 text-white"
                />

                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                  <AuthorFooter
                    author={service.provider}
                    badges={badgesByUser.get(service.provider.id) ?? []}
                    cardId={service.id}
                    showAvailability
                  />
                  <span aria-hidden="true" className="shrink-0 text-sm font-semibold text-indigo-700">
                    Ver →
                  </span>
                </div>
              </div>
                        ))}
        </div>
      )}

      {hasMore && (
        <Link
          href={`/?${nextPageParams.toString()}`}
          scroll={false}
          className="tap flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
        >
          Ver más ({Math.min(PAGE_SIZE, totalCount - resultCount)} de {totalCount - resultCount} restantes)
        </Link>
      )}
    </div>
  );
}
