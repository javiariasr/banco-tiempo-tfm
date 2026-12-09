import type { ReactNode } from 'react';
import Link from 'next/link';
import PageShell from '@/components/PageShell';

/**
 * Plantilla de los textos legales (Hito 6.4): Privacidad, Condiciones y Cookies.
 *
 * Ancho de lectura (form, 42rem), títulos con ancla y enlaces cruzados entre
 * los tres documentos. Los estilos de h2, p y listas se aplican aquí para que
 * cada página solo tenga el texto.
 */
export const LEGAL_UPDATED = '9 de diciembre de 2026';

const LEGAL_LINKS = [
    { href: '/privacy', label: 'Privacidad' },
    { href: '/terms', label: 'Condiciones de uso' },
    { href: '/cookies', label: 'Cookies' },
];

export default function LegalPage({
    title,
    intro,
    current,
    children,
}: {
    title: string;
    intro: ReactNode;
    current: '/privacy' | '/terms' | '/cookies';
    children: ReactNode;
}) {
    return (
        <PageShell width="form" allowPendingWelcome>
            <article className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs">
                <header className="space-y-2 border-b border-slate-200 pb-5">
                    <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
                    <p className="text-xs text-slate-500">Última actualización: {LEGAL_UPDATED}</p>
                    <div className="text-sm text-slate-700 leading-relaxed">{intro}</div>
                </header>

                <div
                    className="pt-2 text-sm text-slate-700 leading-relaxed
                        [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:scroll-mt-20
                        [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1
                        [&_a]:text-indigo-700 [&_a]:underline [&_strong]:text-slate-900 [&_code]:break-all
                        [&_table]:mt-3 [&_table]:w-full [&_table]:text-left [&_th]:py-2 [&_th]:pr-3 [&_th]:font-semibold [&_th]:text-slate-900
                        [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-slate-100"
                >
                    {children}
                </div>

                <nav aria-label="Textos legales" className="mt-8 border-t border-slate-200 pt-5">
                    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                        {LEGAL_LINKS.filter((l) => l.href !== current).map((link) => (
                            <li key={link.href}>
                                <Link href={link.href} className="tap text-indigo-700 hover:underline">
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            </article>
        </PageShell>
    );
}
