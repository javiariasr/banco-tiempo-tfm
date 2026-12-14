'use client';

import { useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';

/**
 * Menú de la cuenta (Hito 8): el mismo en el móvil y en el ordenador. Usa la
 * API nativa popover: se cierra tocando fuera o con Escape, y aquí también al
 * elegir un enlace, porque la barra puede no volver a montarse al navegar.
 */
export default function UserMenu({
    name,
    alert = false,
    alertLabel,
    children,
}: {
    name: string;
    /** Punto rojo en el móvil: allí «Moderación» solo está dentro del menú */
    alert?: boolean;
    alertLabel?: string;
    children: ReactNode;
}) {
    const panel = useRef<HTMLDivElement>(null);
    return (
        <>
            <button
                type="button"
                popoverTarget="user-menu"
                aria-label={`Menú de la cuenta: ${name}${alert && alertLabel ? `, ${alertLabel}` : ''}`}
                className="relative inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-line bg-white p-1 pr-2.5 text-slate-500 transition hover:border-brand-200 hover:shadow-card cursor-pointer"
            >
                <Avatar name={name} size="sm" />
                <ChevronDown aria-hidden="true" className="size-4" />
                {alert && (
                    <span aria-hidden="true" className="lg:hidden absolute left-7 top-0.5 size-3 rounded-full bg-red-600 ring-2 ring-white" />
                )}
            </button>
            <div
                ref={panel}
                id="user-menu"
                popover="auto"
                onClick={(e) => {
                    if ((e.target as HTMLElement).closest('a')) panel.current?.hidePopover();
                }}
                className="m-0 inset-auto top-[4.25rem] right-[max(0.5rem,calc((100%-80rem)/2))] w-[min(19rem,calc(100vw-1rem))] rounded-2xl border border-line bg-white p-2 text-sm text-slate-700 shadow-lift"
            >
                {children}
            </div>
        </>
    );
}
