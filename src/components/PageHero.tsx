import type { ReactNode } from 'react';
import HeroBackLink from '@/components/HeroBackLink';

/**
 * Cabecera de las páginas que no son fichas (Hito 8): título estático, que se
 * pinta al momento, y a la derecha un hueco opcional (el saldo, por ejemplo).
 * La descripción se oculta en móvil salvo que haga falta para entender la página.
 */
export default function PageHero({
    title,
    description,
    back,
    showDescription = false,
    children,
}: {
    title: string;
    description: string;
    back?: { href: string; label: string };
    showDescription?: boolean;
    children?: ReactNode;
}) {
    return (
        <section className="hero-surface rounded-3xl p-5 text-white sm:p-8">
            <div className="grid items-center gap-5 lg:grid-cols-[1fr_auto] lg:gap-10">
                <div className="min-w-0">
                    {back && (
                        <div className="mb-4">
                            <HeroBackLink {...back} />
                        </div>
                    )}
                    <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
                    <p className={`mt-2 max-w-2xl text-pretty ${showDescription ? 'text-sm sm:text-base' : 'hidden sm:block'}`}>{description}</p>
                </div>
                {children}
            </div>
        </section>
    );
}
