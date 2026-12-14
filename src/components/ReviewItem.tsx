import Link from 'next/link';
import { Star } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';

const dateFormatter = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

/** Una reseña recibida, en la ficha de servicio y en el perfil público (Hito 8) */
export default function ReviewItem({
    review,
    about,
}: {
    review: { rating: number; comment: string | null; createdAt: Date; author: { id: string; name: string } };
    /** De qué intercambio viene */
    about?: string;
}) {
    return (
        <li className="rounded-2xl border border-line bg-canvas p-4 sm:p-5">
            <div className="flex items-center gap-3">
                <Avatar name={review.author.name} />
                <div className="min-w-0 flex-1">
                    <Link
                        href={`/users/${review.author.id}`}
                        className="tap-area text-sm font-semibold text-ink transition hover:text-brand-700"
                    >
                        {review.author.name}
                    </Link>
                    <p className="text-xs text-slate-600">{dateFormatter.format(review.createdAt)}</p>
                </div>
                <Stars value={review.rating} />
            </div>
            {about && <p className="mt-3 text-xs font-medium text-brand-700">{about}</p>}
            {review.comment && <p className="mt-2 text-sm leading-relaxed text-slate-700">«{review.comment}»</p>}
        </li>
    );
}

export function Stars({ value }: { value: number }) {
    return (
        <span className="flex shrink-0 gap-0.5">
            <span className="sr-only">{value} de 5 estrellas</span>
            {Array.from({ length: 5 }, (_, i) => (
                <Star
                    key={i}
                    aria-hidden="true"
                    className={`size-4 ${i < value ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`}
                />
            ))}
        </span>
    );
}
