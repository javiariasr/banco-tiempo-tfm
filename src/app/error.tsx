'use client'; // Los límites de error tienen que ser componentes de cliente

import { useEffect } from 'react';
import Link from 'next/link';
import Footer from '@/components/Footer';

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
        <div className="min-h-screen flex flex-col bg-slate-50">
            <header className="bg-white border-b border-slate-200">
                <div className="container-list px-4 h-16 flex items-center">
                    <Link href="/" className="flex items-center gap-2 font-bold text-xl text-slate-900 min-h-11">
                        <span>ChronoShare</span>
                        <span className="text-indigo-600">⏳</span>
                    </Link>
                </div>
            </header>
            <main id="main" tabIndex={-1} className="flex-1 min-h-[calc(100svh-4rem)] px-4 py-16">
                <div className="max-w-md mx-auto text-center space-y-4">
                    <p className="text-5xl" aria-hidden="true">
                        ⚠️
                    </p>
                    <h1 className="text-2xl font-bold text-slate-900">Algo ha fallado</h1>
                    <p className="text-sm text-slate-600">
                        No hemos podido cargar esta página. Prueba de nuevo en unos segundos; si el problema
                        continúa, vuelve al marketplace.
                    </p>
                    {digest && <p className="text-xs text-slate-500">Código del error: {digest}</p>}
                    <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                        <button
                            type="button"
                            onClick={() => retry()}
                            className="tap bg-slate-900 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-600 transition cursor-pointer"
                        >
                            Reintentar
                        </button>
                        <Link
                            href="/"
                            className="tap border border-slate-300 bg-white text-slate-800 px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-50 transition"
                        >
                            Volver al marketplace
                        </Link>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}
