import type { LucideIcon } from 'lucide-react';

/**
 * Insignia de estado con icono SVG (Hito 5, G-13): el icono sigue el color del
 * texto (currentColor), se ve igual en iOS, Android y Windows y no lo lee el
 * lector de pantalla (aria-hidden); el estado lo dice el texto.
 */
export type StatusBadgeDef = { label: string; style: string; icon?: LucideIcon };

export default function StatusBadge({
    badge,
    size = 'md',
    className = '',
}: {
    badge: StatusBadgeDef;
    size?: 'sm' | 'md';
    className?: string;
}) {
    const Icon = badge.icon;
    const pad = size === 'sm' ? 'px-2 py-0.5' : 'px-2.5 py-1';
    return (
        <span className={`inline-flex items-center gap-1 text-xs font-semibold rounded-full ${pad} ${badge.style} ${className}`}>
            {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />}
            {badge.label}
        </span>
    );
}
