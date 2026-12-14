import { Star } from 'lucide-react';
import { formatRating } from '@/lib/format';

/** «★ 4,8 (12)» con icono en lugar de emoji; sin valoraciones, «Nuevo miembro» */
export default function Rating({ average, count, className = '' }: { average: number; count: number; className?: string }) {
    if (count === 0) return <span className={className}>Nuevo miembro</span>;
    return (
        <span className={`inline-flex items-center gap-1 ${className}`}>
            <Star aria-hidden="true" className="size-3.5 shrink-0 fill-amber-500 text-amber-500" />
            <span className="sr-only">Valoración media: </span>
            <span className="font-semibold text-ink">{formatRating(average)}</span>
            <span>
                ({count}
                <span className="sr-only"> {count === 1 ? 'valoración' : 'valoraciones'}</span>)
            </span>
        </span>
    );
}
