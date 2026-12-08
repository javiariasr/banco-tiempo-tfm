'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const PUBLISH_PATHS = ['/services/new', '/help-requests/new', '/workshops/new'];

/**
 * Barra de navegación inferior, solo en móvil y tableta (< lg) y con sesión iniciada.
 * Va fuera del <header>: su `backdrop-blur` crea un bloque contenedor y una
 * barra `fixed` dentro de él quedaría pegada a la cabecera, no a la pantalla.
 */
export default function MobileTabBar({ pendingActionsCount }: { pendingActionsCount: number }) {
    const pathname = usePathname();

    const tabs = [
        { href: '/', icon: '🏠', label: 'Inicio', active: pathname === '/' },
        {
            href: '/exchanges',
            icon: '🔄',
            label: 'Intercambios',
            active: pathname.startsWith('/exchanges'),
            badge: pendingActionsCount,
        },
        { href: '/services/new', icon: '➕', label: 'Publicar', active: PUBLISH_PATHS.includes(pathname), primary: true },
        { href: '/impact', icon: '📊', label: 'Impacto', active: pathname.startsWith('/impact') },
        { href: '/profile', icon: '👤', label: 'Perfil', active: pathname.startsWith('/profile') },
    ];

    return (
        <nav
            id="mobile-tabbar"
            aria-label="Navegación principal"
            className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        >
            <ul className="grid grid-cols-5 h-16">
                {tabs.map((tab) => (
                    <li key={tab.href} className="flex">
                        <Link
                            href={tab.href}
                            aria-current={tab.active ? 'page' : undefined}
                            className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${tab.active ? 'text-indigo-700' : 'text-slate-500'
                                }`}
                        >
                            <span
                                className={`relative inline-flex items-center justify-center text-lg leading-none ${tab.primary
                                        ? 'w-10 h-8 rounded-xl bg-indigo-600 text-white shadow-sm'
                                        : `w-10 h-8 rounded-xl ${tab.active ? 'bg-indigo-50' : ''}`
                                    }`}
                            >
                                <span className={tab.primary ? 'brightness-0 invert' : ''}>{tab.icon}</span>
                                {tab.badge ? (
                                    <span
                                        aria-label={`${tab.badge} ${tab.badge === 1 ? 'acción pendiente' : 'acciones pendientes'}`}
                                        className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-4.5 h-4.5 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold leading-none ring-2 ring-white"
                                    >
                                        {tab.badge > 9 ? '9+' : tab.badge}
                                    </span>
                                ) : null}
                            </span>
                            <span>{tab.label}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
