import type { ReactNode } from 'react';

/**
 * Cabecera de las páginas de la zona personal (Hito 8): título estático, que se
 * pinta al momento, y a la derecha un hueco para el saldo.
 */
export default function PageHero({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
    return (
        <section className="hero-surface rounded-3xl p-5 text-white sm:p-8">
            <div className="grid items-center gap-5 lg:grid-cols-[1fr_auto] lg:gap-10">
                <div className="min-w-0">
                    <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
                    <p className="mt-2 hidden max-w-xl text-pretty sm:block">{description}</p>
                </div>
                {children}
            </div>
        </section>
    );
}
