import Link from 'next/link';
import { Clock } from 'lucide-react';
import ModalityLabel from '@/components/ModalityLabel';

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
}: {
  category: string;
  modality: 'ONLINE' | 'IN_PERSON';
  title: string;
  description: string;
  /** Sin href (vista previa del formulario) el título no es un enlace */
  href?: string;
  price: string;
  priceClass: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md ${priceClass}`}>
            <Clock aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.5} />
            {price}
          </span>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700">
            {category}
          </span>
        </div>
        <span className="shrink-0 text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
          <ModalityLabel modality={modality} />
        </span>
      </div>

      <h2 className="text-lg font-bold text-slate-900 line-clamp-2">
        {href ? (
          <Link
            href={href}
            className="after:absolute after:inset-0 after:rounded-2xl hover:text-indigo-700 group-hover:text-indigo-700 transition"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>

      <p className="text-sm text-slate-600 line-clamp-3">{description}</p>
    </div>
  );
}
