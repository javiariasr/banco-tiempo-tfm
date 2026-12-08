import { Suspense } from 'react';
import type { Metadata } from 'next';
import Navbar from '@/components/Navbar';
import VisitorLanding from '@/components/VisitorLanding';
import { MarketplaceGrid, type MarketplaceSearchParams } from '../_marketplace/MarketplaceGrid';

/**
 * Portada para visitantes (Hito 5, M-01). src/proxy.ts la sirve en «/» cuando
 * no hay cookie de sesión (la URL sigue siendo «/»). La explicación del
 * producto va en el HTML estático, así que el titular se pinta al instante.
 */
export const metadata: Metadata = {
    alternates: { canonical: '/' },
};

export default function VisitorHomePage({ searchParams }: { searchParams: MarketplaceSearchParams }) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="max-w-6xl mx-auto px-4 py-8 space-y-8">
                <VisitorLanding />

                <section id="catalogo" aria-label="Catálogo" className="scroll-mt-20">
                    <Suspense fallback={<div className="text-slate-500 text-sm">Cargando catálogo...</div>}>
                        <MarketplaceGrid searchParams={searchParams} />
                    </Suspense>
                </section>
            </main>
        </div>
    );
}
