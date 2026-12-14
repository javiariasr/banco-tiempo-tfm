import type { ReactNode } from 'react';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';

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
        <PageShell width="form" allowPendingWelcome className="space-y-6">
            <PageHero title={title} description={`Última actualización: ${LEGAL_UPDATED}`} showDescription />
            <article className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card">
                <div className="border-b border-line pb-5 text-base leading-relaxed text-slate-700 [&_a]:text-brand-700 [&_a]:underline [&_strong]:text-ink">
                    {intro}
                </div>

                <div
                    className="pt-2 text-sm text-slate-700 leading-relaxed
                        [&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-ink [&_h2]:scroll-mt-20
                        [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1
                        [&_a]:text-brand-700 [&_a]:underline [&_strong]:text-slate-900 [&_code]:break-all
                        [&_table]:mt-3 [&_table]:w-full [&_table]:text-left [&_th]:py-2 [&_th]:pr-3 [&_th]:font-semibold [&_th]:text-slate-900
                        [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-slate-100"
                >
                    {children}
                </div>

                <nav aria-label="Textos legales" className="mt-8 border-t border-slate-200 pt-5">
                    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                        {LEGAL_LINKS.filter((l) => l.href !== current).map((link) => (
                            <li key={link.href}>
                                <Link href={link.href} className="tap text-brand-700 hover:underline">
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
