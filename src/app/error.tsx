'use client'; // Los límites de error tienen que ser componentes de cliente

import { useEffect } from 'react';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';
import Logo from '@/components/Logo';
import Footer from '@/components/Footer';
import { buttonClass } from '@/components/ui/button';

/**
 * Página de error en castellano (Hito 5, G-06). Sustituye al mensaje por
 * defecto de Next.js cuando falla una página. No muestra detalles técnicos:
 * solo el identificador (digest) para buscarlo en los registros del servidor.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    const digest = error instanceof Error && 'digest' in error ? String(error.digest) : null;

    return (
        <div className="min-h-screen flex flex-col bg-canvas">
            <header className="border-b border-line bg-white px-4">
                <div className="container-list h-16 flex items-center">
                    <Link href="/" className="flex shrink-0 items-center min-h-11">
                        <Logo />
                    </Link>
                </div>
            </header>
            <main id="main" tabIndex={-1} className="flex-1 min-h-[calc(100svh-4rem)] px-4 py-16">
                <div className="max-w-md mx-auto rounded-3xl border border-line bg-white p-6 sm:p-10 shadow-card text-center space-y-4">
                    <span aria-hidden="true" className="mx-auto grid size-16 place-items-center rounded-2xl bg-amber-50 text-amber-700">
                        <TriangleAlert className="size-8" />
                    </span>
                    <h1 className="text-2xl font-extrabold tracking-tight text-ink">Algo ha fallado</h1>
                    <p className="text-sm text-slate-600">
                        No hemos podido cargar esta página. Prueba de nuevo en unos segundos; si el problema
                        continúa, vuelve al catálogo.
                    </p>
                    {digest && <p className="text-xs text-slate-600">Código del error: {digest}</p>}
                    <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                        <button
                            type="button"
                            onClick={() => retry()}
                            className={buttonClass('primary')}
                        >
                            Reintentar
                        </button>
                        <Link
                            href="/"
                            className={buttonClass('secondary')}
                        >
                            Volver al catálogo
                        </Link>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}
