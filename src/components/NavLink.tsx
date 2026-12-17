'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Enlace de la barra superior que marca la sección en la que se está (Hito 8) */
export default function NavLink({
    href,
    section = href,
    title,
    className = '',
    children,
}: {
    href: string;
    /** Prefijo de la sección, si no coincide con href (p. ej. /admin) */
    section?: string;
    title?: string;
    className?: string;
    children: ReactNode;
}) {
    const pathname = usePathname();
    const active = pathname === section || pathname.startsWith(`${section}/`);
    return (
        <Link
            href={href}
            title={title}
            aria-current={active ? 'page' : undefined}
            className={`tap items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm transition ${
                active
                    ? 'bg-brand-50 font-semibold text-brand-700'
                    : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-ink'
            } ${className}`}
        >
            {children}
        </Link>
    );
}
