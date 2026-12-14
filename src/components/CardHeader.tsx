import Link from 'next/link';
import { Clock } from 'lucide-react';
import ModalityLabel from '@/components/ModalityLabel';
import Chip from '@/components/ui/Chip';

/**
 * Cabecera de tarjeta (Hito 5, M-06): el precio va como insignia junto a la
 * categoría y el título es el enlace de la tarjeta, «estirado» con ::after
 * para que toda la tarjeta sea pulsable (Ley de Fitts). La tarjeta necesita
 * `relative`; lo que deba seguir siendo pulsable aparte lleva `relative z-10`.
 */
export default function CardHeader({
  category,
  modality,
  title,
  description,
  href,
  price,
  priceClass,
  heading: Heading = 'h2',
}: {
  category: string;
  modality: 'ONLINE' | 'IN_PERSON';
  title: string;
  description: string;
  /** Sin href (vista previa del formulario) el título no es un enlace */
  href?: string;
  price: string;
  priceClass: string;
  /** Nivel del título según dónde esté la tarjeta */
  heading?: 'h2' | 'h3';
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${priceClass}`}>
            <Clock aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.5} />
            {price}
          </span>
          <Chip tone="brand">{category}</Chip>
        </div>
        <Chip className="shrink-0">
          <ModalityLabel modality={modality} />
        </Chip>
      </div>

      <Heading className="text-base font-bold leading-snug tracking-tight text-ink line-clamp-2">
        {href ? (
          <Link
            href={href}
            className="after:absolute after:inset-0 after:rounded-2xl hover:text-brand-700 group-hover:text-brand-700 transition"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>

      <p className="text-sm leading-relaxed text-slate-600 line-clamp-2">{description}</p>
    </div>
  );
}
