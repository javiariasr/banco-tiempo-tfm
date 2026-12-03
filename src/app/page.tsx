import { Suspense } from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ServiceStatus, ServiceModality } from '@prisma/client';
import Navbar from '@/components/Navbar';
import MarketplaceFilters from '@/components/MarketplaceFilters';
import { createClient } from '@/utils/supabase/server';
import { connection } from 'next/server';

async function ServicesGrid({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    modality?: string;
    universityId?: string;
    campusCenterId?: string;
  }>;
}) {
  await connection();
  const { q, category, modality, universityId, campusCenterId } = await searchParams;

  const activeCategory = category && category !== 'Todas' ? category : undefined;
  const activeModality =
    modality === ServiceModality.ONLINE || modality === ServiceModality.IN_PERSON
      ? modality
      : undefined;
  const activeUniversityId = universityId?.trim() || undefined;
  const activeCampusCenterId = campusCenterId?.trim() || undefined;

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  const [services, universities, currentUser] = await Promise.all([
    prisma.service.findMany({
      where: {
        status: ServiceStatus.ACTIVE,
        ...(activeCategory ? { category: activeCategory } : {}),
        ...(activeModality ? { modality: activeModality } : {}),
        ...(activeUniversityId || activeCampusCenterId
          ? {
            provider: {
              ...(activeUniversityId ? { universityId: activeUniversityId } : {}),
              ...(activeCampusCenterId ? { campusCenterId: activeCampusCenterId } : {}),
            },
          }
          : {}),
        ...(q
          ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
          : {}),
      },
      include: {
        provider: {
          select: {
            id: true,
            name: true,
            universityOrArea: true,
            ratingAvg: true,
            ratingCount: true,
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
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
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

  const userUniversityLabel = currentUser?.university
    ? currentUser.university.acronym || currentUser.university.name
    : null;

  const userCampusCenterLabel = currentUser?.campusCenter?.name
    ? currentUser.campusCenter.name.length > 26
      ? `${currentUser.campusCenter.name.slice(0, 26)}…`
      : currentUser.campusCenter.name
    : null;

  return (
    <div className="space-y-6">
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
          Mostrando <strong className="text-slate-700">{services.length}</strong>{' '}
          {services.length === 1 ? 'servicio disponible' : 'servicios disponibles'}
        </span>
      </div>

      {/* Listado de tarjetas */}
      {services.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <p className="text-slate-500 text-base">
            No se encontraron servicios con esos filtros.
          </p>
          <Link
            href="/"
            className="text-indigo-600 text-sm font-medium hover:underline mt-2 inline-block"
          >
            Ver todos los servicios
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((service) => {
            const affiliationLabel = service.provider.university
              ? service.provider.university.acronym || service.provider.university.name
              : service.provider.universityOrArea;

            return (
              <div
                key={service.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
                      {service.category}
                    </span>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                      {service.modality === ServiceModality.ONLINE ? '💻 Online' : '📍 Presencial'}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-900 line-clamp-2">
                    {service.title}
                  </h2>

                  <p className="text-sm text-slate-600 line-clamp-3">
                    {service.description}
                  </p>
                </div>

                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/users/${service.provider.id}`}
                      className="text-sm font-semibold text-slate-800 hover:text-indigo-600 transition truncate block"
                    >
                      {service.provider.name}
                    </Link>
                    <p className="text-xs text-slate-500 truncate">
                      {service.provider.ratingCount > 0
                        ? `⭐ ${service.provider.ratingAvg.toFixed(1)} (${service.provider.ratingCount})`
                        : 'Nuevo miembro'}
                      {affiliationLabel ? ` · 🎓 ${affiliationLabel}` : ''}
                    </p>
                    {service.provider.campusCenter && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        🏛️ {service.provider.campusCenter.name}
                      </p>
                    )}
                  </div>

                  <Link
                    href={`/services/${service.id}`}
                    className="shrink-0 bg-slate-900 text-white px-3.5 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-600 transition"
                  >
                    {service.hoursCost}h · Ver
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    modality?: string;
    universityId?: string;
    campusCenterId?: string;
  }>;
}) {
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
          </p>
        </section>

        <Suspense fallback={<div className="text-slate-500 text-sm">Cargando catálogo de servicios...</div>}>
          <ServicesGrid searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}