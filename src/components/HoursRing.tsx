/**
 * Anillo del monedero (Hito 8): la parte disponible del total de horas. Es
 * decorativo; las cifras van escritas al lado.
 */
export default function HoursRing({ share, value, caption }: { share: number; value: string; caption: string }) {
    const length = 2 * Math.PI * 15.5;
    const filled = Math.max(0, Math.min(1, share)) * length;
    return (
        <span aria-hidden="true" className="relative grid size-24 shrink-0 place-items-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 size-24 -rotate-90">
                <defs>
                    <linearGradient id="hours-ring" x1="0" x2="1">
                        <stop offset="0" stopColor="#2563eb" />
                        <stop offset="1" stopColor="#7c3aed" />
                    </linearGradient>
                </defs>
                <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-brand-100" strokeWidth="3.5" />
                {filled > 0 && (
                    <circle
                        cx="18"
                        cy="18"
                        r="15.5"
                        fill="none"
                        stroke="url(#hours-ring)"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={`${filled} ${length}`}
                    />
                )}
            </svg>
            <span className="text-center leading-none">
                <span className="text-gradient block text-2xl font-extrabold">{value}</span>
                <span className="text-xs font-semibold text-slate-600">{caption}</span>
            </span>
        </span>
    );
}
