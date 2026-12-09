import Link from 'next/link';

/**
 * Pie de página común (Hito 5, G-14): un sitio estable para la ayuda («Cómo
 * funciona»), el impacto, las insignias, el Fondo Comunitario, la autoría y,
 * desde el Hito 6.4, los textos legales.
 * En el móvil queda por encima del hueco que reserva la barra inferior.
 * Nielsen n.º 10 (Ayuda y documentación).
 */
const LINKS = [
    { href: '/inicio-visitante#como-funciona', label: 'Cómo funciona' },
    { href: '/impact', label: 'Impacto' },
    { href: '/impact#insignias', label: 'Insignias' },
    { href: '/impact#fondo-comunitario', label: 'Fondo Comunitario' },
];

// Textos legales (Hito 6.4, RGPD y LSSI-CE): siempre a un clic desde cualquier página
const LEGAL_LINKS = [
    { href: '/privacy', label: 'Privacidad' },
    { href: '/terms', label: 'Condiciones de uso' },
    { href: '/cookies', label: 'Cookies' },
];

export default function Footer() {
    return (
        <footer className="border-t border-slate-200 bg-white">
            <div className="container-list px-4 py-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between text-sm text-slate-600">
                <div>
                    <p className="font-semibold text-slate-800">
                        ChronoShare <span aria-hidden="true">⏳</span>
                    </p>
                    <p className="text-xs mt-0.5">Banco de Tiempo Universitario · Trabajo Fin de Máster</p>
                </div>
                <nav aria-label="Pie de página" className="space-y-1 sm:text-right">
                    <ul className="flex flex-wrap gap-x-5 sm:justify-end">
                        {LINKS.map((link) => (
                            <li key={link.href}>
                                <Link href={link.href} className="tap hover:text-indigo-700 hover:underline">
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <ul className="flex flex-wrap gap-x-5 text-xs sm:justify-end">
                        {LEGAL_LINKS.map((link) => (
                            <li key={link.href}>
                                <Link href={link.href} className="tap hover:text-indigo-700 hover:underline">
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            </div>
        </footer>
    );
}
