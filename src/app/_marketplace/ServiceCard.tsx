/**
 * Tarjeta de servicio del catálogo y piezas que comparte con las de peticiones
 * y talleres. También se usa en las fichas y en el perfil público (Hito 8).
 */
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Prisma, type ServiceModality } from '@prisma/client';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';
import BadgeIcons from '@/components/BadgeIcons';
import CardHeader from '@/components/CardHeader';
import Avatar from '@/components/ui/Avatar';
import Rating from '@/components/ui/Rating';
import type { UserBadge } from '@/lib/badges';
import { formatHours } from '@/lib/format';

/** Las tres clases de tarjeta comparten forma; las distingue el color del precio */
export const CARD_CLASS =
  'animate-rise group relative flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition duration-300 hover:border-brand-200 hover:shadow-lift';

/** Datos públicos del autor que se muestran en las tarjetas de ambas pestañas. */
export const authorCardSelect = {
  id: true,
  name: true,
  universityOrArea: true,
  ratingAvg: true,
  ratingCount: true,
  availableTodayUntil: true,
  university: { select: { name: true, acronym: true } },
} satisfies Prisma.UserSelect;

type AuthorCard = Prisma.UserGetPayload<{ select: typeof authorCardSelect }>;

export function AuthorFooter({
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

export default function ServiceCard({
  service,
  badges = [],
}: {
  service: {
    id: string;
    category: string;
    modality: ServiceModality;
    title: string;
    description: string;
    hoursCost: number;
    /** Sin autor (en su propio perfil) la tarjeta no lleva pie */
    provider?: AuthorCard;
  };
  badges?: UserBadge[];
}) {
  return (
    <div className={CARD_CLASS}>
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
      {service.provider && (
        <AuthorFooter author={service.provider} badges={badges} cardId={service.id} showAvailability />
      )}
    </div>
  );
}
