import { Megaphone, Puzzle, Star, type LucideIcon } from 'lucide-react';
import type { BadgeKey } from '@/lib/badges';

const ICONS: Record<BadgeKey, LucideIcon> = { mentor: Star, polyvalent: Puzzle, ambassador: Megaphone };

const SIZES = { xs: 'size-5 [&_svg]:size-3', sm: 'size-6 [&_svg]:size-3.5', lg: 'size-11 [&_svg]:size-5.5' };

/**
 * Dibujo de una insignia (Hito 8): sustituye a los emojis, que cambian de un
 * móvil a otro. Decorativo: el nombre va siempre en texto o en aria-label.
 */
export default function BadgeMark({ badge, size = 'sm', earned = true }: { badge: BadgeKey; size?: keyof typeof SIZES; earned?: boolean }) {
    const Icon = ICONS[badge];
    return (
        <span
            aria-hidden="true"
            className={`inline-grid shrink-0 place-items-center rounded-full ${SIZES[size]} ${
                earned ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300' : 'bg-slate-100 text-slate-500 ring-1 ring-slate-300'
            }`}
        >
            <Icon strokeWidth={2.25} />
        </span>
    );
}
