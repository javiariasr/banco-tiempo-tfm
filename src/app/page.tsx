import { Suspense } from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import {
  HelpOfferStatus,
  HelpRequestStatus,
  Prisma,
  ServiceModality,
  ServiceStatus,
} from '@prisma/client';
import Navbar from '@/components/Navbar';
import MarketplaceFilters from '@/components/MarketplaceFilters';
import { createClient } from '@/utils/supabase/server';
import { connection } from 'next/server';
import BadgeIcons from '@/components/BadgeIcons';
import { getBadgesForUsers, type UserBadge } from '@/lib/badges';

type MarketplaceSearchParams = Promise<{
  q?: string;
  category?: string;
  modality?: string;
  universityId?: string;
  campusCenterId?: string;
  tab?: string;
}>;

/** Datos públicos del autor que se muestran en las tarjetas de ambas pestañas. */
const authorCardSelect = {
  id: true,
  name: true,
  universityOrArea: true,
  ratingAvg: true,
  ratingCount: true,
  university: { select: { name: true, acronym: true } },
  campusCenter: { select: { name: true } },
} satisfies Prisma.UserSelect;

type AuthorCard = Prisma.UserGetPayload<{ select: typeof authorCardSelect }>;

function AuthorFooter({
  author,
  badges,
  cardId,
}: {
  author: AuthorCard;
  badges: UserBadge[];
  cardId: string;
}) {
  const affiliationLabel = author.university
    ? author.university.acronym || author.university.name
    : author.universityOrArea;

  return (
    <div className="min-w-0">
      <Link
        href={`/users/${author.id}`}
        className="text-sm font-semibold text-slate-800 hover:text-indigo-600 transition truncate block"
      >
        {author.name}
      </Link>
      <p className="text-xs text-slate-500 truncate">
        {author.ratingCount > 0
          ? `⭐ ${author.ratingAvg.toFixed(1)} (${author.ratingCount})`
          : 'Nuevo miembro'}
        {badges.some((b) => b.earned) && (
          <>
            {' · '}
            <BadgeIcons badges={badges} uid={cardId} />
          </>
        )}
        {affiliationLabel ? ` · 🎓 ${affiliationLabel}` : ''}
      </p>
      {author.campusCenter && (
        <p className="text-[11px] text-slate-400 truncate mt-0.5">
          🏛️ {author.campusCenter.name}
        </p>
      )}
    </div>
  );
}

function CardHeader({
  category,
  modality,
  title,
  description,
}: {
  category: string;
  modality: ServiceModality;
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
          {category}
        </span>
        <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
          {modality === ServiceModality.ONLINE ? '💻 Online' : '📍 Presencial'}
        </span>
      </div>

      <h2 className="text-lg font-bold text-slate-900 line-clamp-2">{title}</h2>

      <p className="text-sm text-slate-600 line-clamp-3">{description}</p>
    </div>
  );
}

function MarketplaceTabs({
  isRequestsTab,
  params,
}: {
  isRequestsTab: boolean;
  params: Record<string, string | undefined>;
}) {
  // Al cambiar de pestaña se conservan los filtros activos
  const buildHref = (tab: 'offers' | 'requests') => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (key !== 'tab' && value) query.set(key, value);
    });
    if (tab === 'requests') query.set('tab', 'requests');
    const qs = query.toString();
    return qs ? `/?${qs}` : '/';
  };

  const tabs = [
    { key: 'offers', label: '💡 Ofertas', active: !isRequestsTab },
    { key: 'requests', label: '🙋 Busco ayuda', active: isRequestsTab },
  ] as const;

  return (
    <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-sm font-semibold shadow-2xs">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={buildHref(tab.key)}
          aria-current={tab.active ? 'page' : undefined}
          className={`px-4 py-2 rounded-lg transition ${tab.active
            ? 'bg-indigo-600 text-white'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}

async function MarketplaceGrid({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  await connection();
  const params = await searchParams;
  const { q, category, modality, universityId, campusCenterId } = params;
  const isRequestsTab = params.tab === 'requests';

  const activeCategory = category && category !== 'Todas' ? category : undefined;
  const activeModality =
    modality === ServiceModality.ONLINE || modality === ServiceModality.IN_PERSON
      ? modality
      : undefined;
  const activeUniversityId = universityId?.trim() || undefined;
  const activeCampusCenterId = campusCenterId?.trim() || undefined;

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

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  const [services, helpRequests, universities, currentUser] = await Promise.all([
    isRequestsTab
      ? Promise.resolve([])
      : prisma.service.findMany({
        where: {
          status: ServiceStatus.ACTIVE,
          ...commonWhere,
          ...(authorWhere ? { provider: authorWhere } : {}),
        },
        include: { provider: { select: authorCardSelect } },
        orderBy: { createdAt: 'desc' },
      }),
    isRequestsTab
      ? prisma.helpRequest.findMany({
        where: {
          status: HelpRequestStatus.OPEN,
          ...commonWhere,
          ...(authorWhere ? { requester: authorWhere } : {}),
        },
        include: {
          requester: { select: authorCardSelect },
          _count: { select: { offers: { where: { status: HelpOfferStatus.PENDING } } } },
        },
        orderBy: { createdAt: 'desc' },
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
  ]);

  // Insignias de todos los autores visibles, en una sola tanda de consultas
  const badgesByUser = await getBadgesForUsers([
    ...services.map((service) => service.provider.id),
    ...helpRequests.map((request) => request.requester.id),
  ]);

  const userUniversityLabel = currentUser?.university
    ? currentUser.university.acronym || currentUser.university.name
    : null;

  const userCampusCenterLabel = currentUser?.campusCenter?.name
    ? currentUser.campusCenter.name.length > 26
      ? `${currentUser.campusCenter.name.slice(0, 26)}…`
      : currentUser.campusCenter.name
    : null;

  const resultCount = isRequestsTab ? helpRequests.length : services.length;
  const resultLabel = isRequestsTab
    ? resultCount === 1
      ? 'petición de ayuda abierta'
      : 'peticiones de ayuda abiertas'
    : resultCount === 1
      ? 'servicio disponible'
      : 'servicios disponibles';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MarketplaceTabs isRequestsTab={isRequestsTab} params={params} />
        {isRequestsTab && authUser && (
          <Link
            href="/help-requests/new"
            className="text-sm font-semibold text-indigo-600 hover:underline"
          >
            + Pedir ayuda
          </Link>
        )}
      </div>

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
          Mostrando <strong className="text-slate-700">{resultCount}</strong> {resultLabel}
        </span>
      </div>

      {/* Listado de tarjetas */}
      {resultCount === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <p className="text-slate-500 text-base">
            {isRequestsTab
              ? 'No hay peticiones de ayuda abiertas con esos filtros.'
              : 'No se encontraron servicios con esos filtros.'}
          </p>
          <Link
            href={isRequestsTab ? '/?tab=requests' : '/'}
            className="text-indigo-600 text-sm font-medium hover:underline mt-2 inline-block"
          >
            {isRequestsTab ? 'Ver todas las peticiones' : 'Ver todos los servicios'}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isRequestsTab
            ? helpRequests.map((request) => (
              <div
                key={request.id}
                className="bg-white rounded-2xl border border-rose-100 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
              >
                <CardHeader
                  category={request.category}
                  modality={request.modality}
                  title={request.title}
                  description={request.description}
                />
                <p className="text-[11px] text-slate-400 mt-3">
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
                  <Link
                    href={`/help-requests/${request.id}`}
                    className="shrink-0 bg-rose-600 text-white px-3.5 py-2 rounded-lg text-sm font-semibold hover:bg-rose-700 transition"
                  >
                    Ofrece {request.hoursOffered}h
                  </Link>
                </div>
              </div>
            ))
            : services.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
              >
                <CardHeader
                  category={service.category}
                  modality={service.modality}
                  title={service.title}
                  description={service.description}
                />

                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                  <AuthorFooter
                    author={service.provider}
                    badges={badgesByUser.get(service.provider.id) ?? []}
                    cardId={service.id}
                  />
                  <Link
                    href={`/services/${service.id}`}
                    className="shrink-0 bg-slate-900 text-white px-3.5 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-600 transition"
                  >
                    {service.hoursCost}h · Ver
                  </Link>
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

export default function HomePage({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
        <Navbar />
      </Suspense>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        <section className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-6 sm:p-8 text-white">
          <h1 className="text-2xl sm:text-3xl font-bold">
            Marketplace de Talento y Tiempo
          </h1>
          <p className="text-indigo-100 mt-2 max-w-2xl text-sm sm:text-base">
            Aprende habilidades nuevas, resuelve dudas académicas o recibe ayuda en casa pagando únicamente con tus horas.
            ¿Necesitas algo concreto? Publícalo en «Busco ayuda» y deja que la comunidad se ofrezca.
          </p>
        </section>

        <Suspense fallback={<div className="text-slate-500 text-sm">Cargando catálogo...</div>}>
          <MarketplaceGrid searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
