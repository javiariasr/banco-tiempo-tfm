import Link from 'next/link';
import Logo from '@/components/Logo';

/**
 * Pie de página común (Hito 5, G-14): un sitio estable para la ayuda («Cómo
 * funciona»), el impacto, las insignias, el Fondo Comunitario, la autoría y,
 * desde el Hito 6.4, los textos legales.
 * En el móvil queda por encima del hueco que reserva la barra inferior.
 * Nielsen n.º 10 (Ayuda y documentación).
 */
const GROUPS = [
    {
        title: 'Comunidad',
        links: [
            { href: '/inicio-visitante#como-funciona', label: 'Cómo funciona' },
            { href: '/impact', label: 'Impacto' },
            { href: '/impact#insignias', label: 'Insignias' },
            { href: '/impact#fondo-comunitario', label: 'Fondo Comunitario' },
        ],
    },
    {
        // Textos legales (Hito 6.4, RGPD y LSSI-CE): siempre a un clic desde cualquier página
        title: 'Legal',
        links: [
            { href: '/privacy', label: 'Privacidad' },
            { href: '/terms', label: 'Condiciones de uso' },
            { href: '/cookies', label: 'Cookies' },
        ],
    },
];

export default function Footer() {
    return (
        <footer className="border-t border-line bg-white px-4">
            <div className="container-list grid gap-8 py-10 text-sm text-slate-600 md:grid-cols-[1fr_auto]">
                <div className="max-w-sm space-y-2">
                    <Logo />
                    <p>Una hora de ayuda vale una hora, sea cual sea el servicio.</p>
                    <p className="text-xs">Banco de Tiempo Universitario · Trabajo Fin de Máster</p>
                </div>
                <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-8 sm:gap-x-16">
                    {GROUPS.map((group) => (
                        <div key={group.title}>
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{group.title}</h2>
                            <ul className="mt-2 lg:space-y-2">
                                {group.links.map((link) => (
                                    <li key={link.href}>
                                        <Link href={link.href} className="tap transition hover:text-brand-700 hover:underline">
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </nav>
            </div>
        </footer>
    );
}
