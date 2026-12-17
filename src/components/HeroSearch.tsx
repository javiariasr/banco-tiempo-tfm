'use client';

import { Search } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

/** Búsquedas de ejemplo: todas dan resultados con los datos de demostración */
const EXAMPLES = ['Excel', 'Inglés', 'Cálculo', 'Exámenes'];

/**
 * Buscador de la cabecera de la portada (Hito 8). Conserva la pestaña y los
 * filtros activos, y baja al catálogo para que se vean los resultados.
 */
export default function HeroSearch() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();
    const current = searchParams.get('q') ?? '';

    const search = (text: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete('page');
        if (text.trim()) params.set('q', text.trim());
        else params.delete('q');
        const qs = params.toString();
        startTransition(() => router.push(`/${qs ? `?${qs}` : ''}#catalogo`));
    };

    return (
        <HeroSearchForm
            key={current}
            defaultValue={current}
            isPending={isPending}
            onSubmit={(e) => {
                e.preventDefault();
                search(String(new FormData(e.currentTarget).get('q') ?? ''));
            }}
            onExample={search}
        />
    );
}

/** También sin JavaScript (y mientras carga): es un formulario GET normal */
export function HeroSearchForm({
    defaultValue,
    isPending = false,
    onSubmit,
    onExample,
}: {
    defaultValue?: string;
    isPending?: boolean;
    onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
    onExample?: (text: string) => void;
}) {
    return (
        <div>
            <form
                action="/"
                role="search"
                onSubmit={onSubmit}
                className="flex max-w-xl items-center gap-2 rounded-2xl bg-white p-1.5 pl-3.5 text-ink ring-4 ring-white/20"
            >
                <Search aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
                <label htmlFor="home-search" className="sr-only">
                    Buscar en el catálogo
                </label>
                <input
                    id="home-search"
                    name="q"
                    type="search"
                    enterKeyHint="search"
                    defaultValue={defaultValue}
                    placeholder="¿Qué necesitas?"
                    className="min-h-11 w-full min-w-0 rounded-lg bg-transparent px-1.5 text-base outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-brand-500"
                />
                <button
                    type="submit"
                    className="tap min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 sm:px-5 cursor-pointer"
                >
                    Buscar
                </button>
            </form>
            <p role="status" className="sr-only">
                {isPending ? 'Buscando…' : ''}
            </p>
            <div className="mt-4 hidden flex-wrap items-center gap-2 text-sm sm:flex">
                <span>Prueba con:</span>
                {EXAMPLES.map((text) => (
                    <button
                        key={text}
                        type="button"
                        onClick={() => onExample?.(text)}
                        className="tap rounded-full bg-ink/25 px-3 py-1 text-sm font-medium ring-1 ring-white/30 transition hover:bg-white hover:text-brand-700 cursor-pointer"
                    >
                        {text}
                    </button>
                ))}
            </div>
        </div>
    );
}
