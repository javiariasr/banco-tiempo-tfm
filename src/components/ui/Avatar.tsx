/**
 * Círculo con las iniciales (Hito 8). Decorativo: el nombre va siempre escrito
 * al lado, así que el lector de pantalla lo omite.
 */
const SIZES = {
    sm: 'size-8 text-xs',
    md: 'size-10 text-sm',
    lg: 'size-14 text-lg',
};

export function initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    return words
        .slice(0, 2)
        .map((w) => Array.from(w)[0].toLocaleUpperCase('es'))
        .join('');
}

export default function Avatar({ name, size = 'md', className = '' }: { name: string; size?: keyof typeof SIZES; className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={`inline-grid shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-800 ${SIZES[size]} ${className}`}
        >
            {initials(name) || '?'}
        </span>
    );
}
