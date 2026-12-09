import Link from 'next/link';

/**
 * Pie de página común (Hito 5, G-14): un sitio estable para la ayuda («Cómo
 * funciona»), el impacto, las insignias, el Fondo Comunitario y la autoría.
 * En el móvil queda por encima del hueco que reserva la barra inferior.
 * Nielsen n.º 10 (Ayuda y documentación).
 */
const LINKS = [
    { href: '/inicio-visitante#como-funciona', label: 'Cómo funciona' },
    { href: '/impact', label: 'Impacto' },
    { href: '/impact#insignias', label: 'Insignias' },
    { href: '/impact#fondo-comunitario', label: 'Fondo Comunitario' },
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
                <nav aria-label="Pie de página">
                    <ul className="flex flex-wrap gap-x-5">
                        {LINKS.map((link) => (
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
