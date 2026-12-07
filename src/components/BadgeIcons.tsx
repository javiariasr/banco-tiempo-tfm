import type { UserBadge } from '@/lib/badges';

/**
 * Insignias conseguidas en formato compacto, para tarjetas y fichas.
 * - Por defecto: solo emojis; al pasar el ratón aparecen el nombre y una frase
 *   que explica qué ha hecho la persona para conseguirla.
 * - `withNames`: etiquetas con emoji y nombre (la frase, al pasar el ratón).
 */
export default function BadgeIcons({
    badges,
    withNames = false,
}: {
    badges: UserBadge[];
    withNames?: boolean;
}) {
    const earned = badges.filter((b) => b.earned);
    if (earned.length === 0) {
        return null;
    }

    if (withNames) {
        return (
            <span className="inline-flex flex-wrap items-center gap-1.5">
                {earned.map((badge) => (
                    <span
                        key={badge.key}
                        title={badge.summary}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 cursor-help"
                    >
                        <span aria-hidden="true">{badge.emoji}</span>
                        {badge.name}
                    </span>
                ))}
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-0.5 align-middle">
            {earned.map((badge) => (
                <span
                    key={badge.key}
                    title={`${badge.emoji} ${badge.name}\n${badge.summary}`}
                    role="img"
                    aria-label={`Insignia ${badge.name}: ${badge.summary}`}
                    className="cursor-help leading-none"
                >
                    {badge.emoji}
                </span>
            ))}
        </span>
    );
}
