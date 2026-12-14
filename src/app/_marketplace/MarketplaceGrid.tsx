/**
 * Catálogo del marketplace (servicios, «Busco ayuda» y talleres) con sus
 * filtros. Lo comparten la portada con sesión (app/page.tsx) y la de
 * visitantes (app/inicio-visitante/page.tsx) (Hito 5, M-01).
 * La carpeta empieza por «_»: es privada y no crea ninguna ruta.
 */
import Link from 'next/link';
import { ArrowRight, CalendarDays, HandHelping, Lightbulb, Plus, SearchX, Users } from 'lucide-react';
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
import AvailableTodayBadge from '@/components/AvailableTodayBadge';
import Avatar from '@/components/ui/Avatar';
import Rating from '@/components/ui/Rating';
import { buttonClass } from '@/components/ui/button';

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

/** Las tres clases de tarjeta comparten forma; las distingue el color del precio */
const CARD_CLASS =
  'animate-rise group relative flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition duration-300 hover:border-brand-200 hover:shadow-lift';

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
    <div className="mt-auto space-y-2.5 pt-4">
      {showAvailability && <AvailableTodayBadge until={author.availableTodayUntil} size="xs" />}
      <div className="flex items-center gap-2.5 border-t border-line pt-3.5">
        <Avatar name={author.name} size="sm" />
        <div className="min-w-0 flex-1">
          {/* Nombre e insignias en la misma línea y separados: las zonas táctiles
              ampliadas (tap-area) crecen en vertical y así no pisan otro control
              (Hito 5, M-07; WCAG 2.5.8). Van por encima (z-10) del enlace que
              cubre la tarjeta, para seguir abriendo el perfil (M-06). */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/users/${author.id}`}
              className="tap-area relative z-10 text-sm font-semibold text-slate-800 hover:text-brand-600 transition truncate"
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
            <Rating average={author.ratingAvg} count={author.ratingCount} className="align-bottom" />
            {affiliationLabel ? ` · ${affiliationLabel}` : ''}
          </p>
        </div>
        {/* Señal de que la tarjeta se abre: el enlace es el título, que la cubre entera */}
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition group-hover:bg-brand-600 group-hover:text-white"
        >
          <ArrowRight className="size-4" />
        </span>
      </div>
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
    <div className="grid w-full grid-cols-3 rounded-2xl bg-white border border-line p-1 text-xs font-semibold shadow-card sm:inline-flex sm:w-auto sm:text-sm">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={buildHref(tab.key)}
          aria-current={activeTab === tab.key ? 'page' : undefined}
          className={`tap flex items-center justify-center gap-1.5 text-center px-1.5 sm:px-4 py-2 rounded-xl sm:whitespace-nowrap transition ${activeTab === tab.key
            ? 'bg-ink text-white'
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

export async function MarketplaceGrid({
  searchParams,
  showSearch = true,
}: {
  searchParams: MarketplaceSearchParams;
  /** false si la página ya tiene su propio buscador (cabecera de la portada con sesión) */
  showSearch?: boolean;
}) {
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
            className={buttonClass('secondary')}
          >
            <Plus aria-hidden="true" className="size-4 shrink-0" />
            Pedir ayuda
          </Link>
        )}
        {isWorkshopsTab && authUser && (
          <Link
            href="/workshops/new"
            className={buttonClass('secondary')}
          >
            <Plus aria-hidden="true" className="size-4 shrink-0" />
            Organizar un taller
          </Link>
        )}
      </div>

      {isWorkshopsTab && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 text-sm text-slate-700">
          <p>
            <strong className="text-violet-950">Talleres grupales:</strong> una persona enseña a varias en
            una sesión con fecha y plazas. Cada asistente paga la duración del taller. El ponente cobra como
            máximo {new Intl.NumberFormat('es-ES').format(PROVIDER_CAP_MULTIPLIER)} veces esa duración y{' '}
            <strong>el resto va al Fondo Comunitario</strong>, una bolsa común de horas de toda la comunidad.{' '}
            <Link href="/impact#fondo-comunitario" className="text-brand-600 font-medium hover:underline">
              ¿Por qué?
            </Link>
          </p>
        </div>
      )}

      <MarketplaceFilters
        showSearch={showSearch}
        universities={universities}
        userUniversityId={currentUser?.universityId}
        userUniversityLabel={userUniversityLabel}
        userCampusCenterId={currentUser?.campusCenterId}
        userCampusCenterLabel={userCampusCenterLabel}
      />

      {/* Contador de resultados */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-bold tracking-tight text-ink">
          {q
            ? `Resultados de «${q}»`
            : isRequestsTab
              ? 'Quién busca ayuda'
              : isWorkshopsTab
                ? 'Próximos talleres'
                : 'Servicios para intercambiar'}
        </h2>
        <p className="text-sm text-slate-600">
          Mostrando <strong className="text-ink">{resultCount}</strong>
          {totalCount > resultCount ? (
            <>
              {' '}de <strong className="text-ink">{totalCount}</strong>
            </>
          ) : null}{' '}
          {resultLabel}
        </p>
      </div>

      {/* Listado de tarjetas */}
      {resultCount === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center">
          <span aria-hidden="true" className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <SearchX className="size-6" />
          </span>
          <p className="text-slate-600 text-base">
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
            className="text-brand-600 text-sm font-medium hover:underline mt-2 inline-block"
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
              <Link href="/workshops/new" className="text-brand-600 font-medium hover:underline">
                Organiza un taller
              </Link>
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {isWorkshopsTab
            ? workshops.map((workshop) => {
              const seatsLeft = Math.max(0, workshop.maxParticipants - workshop.bookedCount);
              return (
                <div
                  key={workshop.id}
                  className={CARD_CLASS}
                >
                  <CardHeader
                    category={workshop.category}
                    modality={workshop.modality}
                    title={workshop.title}
                    description={workshop.description}
                    href={`/workshops/${workshop.id}`}
                    price={`${formatHours(workshop.durationHours)} por persona`}
                    priceClass="bg-violet-100 text-violet-800"
                    heading="h3"
                  />
                  <div className="mt-3 space-y-1 text-xs">
                    <p className="font-semibold text-slate-700 first-letter:uppercase">
                      <CalendarDays aria-hidden="true" className="mr-1 inline size-3.5 -mt-0.5 text-violet-700" />
                      {workshopDateFormatter.format(workshop.scheduledAt)}
                    </p>
                    <p className={seatsLeft === 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                      {seatsLeft === 0
                        ? 'Completo'
                        : `${seatsLeft} de ${workshop.maxParticipants} plazas libres`}
                    </p>
                  </div>

                  <AuthorFooter
                      author={workshop.provider}
                      badges={badgesByUser.get(workshop.provider.id) ?? []}
                      cardId={workshop.id}
                    />
                </div>
              );
            })
            : isRequestsTab
            ? helpRequests.map((request) => (
              <div
                key={request.id}
                className={CARD_CLASS}
              >
                <CardHeader
                  category={request.category}
                  modality={request.modality}
                  title={request.title}
                  description={request.description}
                  href={`/help-requests/${request.id}`}
                  price={`Ofrece ${formatHours(request.hoursOffered)}`}
                  priceClass="bg-rose-100 text-rose-800"
                  heading="h3"
                />
                <p className="text-xs text-slate-500 mt-3">
                  {request._count.offers === 0
                    ? 'Sin ofertas todavía'
                    : `${request._count.offers} ${request._count.offers === 1 ? 'persona se ha ofrecido' : 'personas se han ofrecido'}`}
                </p>

                <AuthorFooter
                    author={request.requester}
                    badges={badgesByUser.get(request.requester.id) ?? []}
                    cardId={request.id}
                  />
              </div>
            ))
            : services.map((service) => (
              <div
                key={service.id}
                className={CARD_CLASS}
              >
                <CardHeader
                  category={service.category}
                  modality={service.modality}
                  title={service.title}
                  description={service.description}
                  href={`/services/${service.id}`}
                  price={formatHours(service.hoursCost)}
                  priceClass="bg-ink text-white"
                  heading="h3"
                />

                <AuthorFooter
                    author={service.provider}
                    badges={badgesByUser.get(service.provider.id) ?? []}
                    cardId={service.id}
                    showAvailability
                  />
              </div>
                        ))}
        </div>
      )}

      {hasMore && (
        <Link
          href={`/?${nextPageParams.toString()}`}
          scroll={false}
          className={buttonClass('secondary', 'lg', 'w-full')}
        >
          Ver más ({Math.min(PAGE_SIZE, totalCount - resultCount)} de {totalCount - resultCount} restantes)
        </Link>
      )}
    </div>
  );
}
