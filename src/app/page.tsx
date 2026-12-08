import { Suspense } from 'react';
import Navbar from '@/components/Navbar';
import HomeHero from '@/components/HomeHero';
import { MarketplaceGrid, type MarketplaceSearchParams } from './_marketplace/MarketplaceGrid';

/**
 * Portada con sesión: saludo con el saldo y el catálogo arriba.
 * Sin cookie de sesión, src/proxy.ts sirve en su lugar /inicio-visitante,
 * cuya explicación del producto va en el HTML estático (Hito 5, M-01).
 */
export default function HomePage({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
        <Navbar />
      </Suspense>

      <main id="main" tabIndex={-1} className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* Portada con sesión: título estático y saludo con el saldo (Hito 5, M-01) */}
        <HomeHero />

        <section id="catalogo" aria-label="Catálogo" className="scroll-mt-20">
          <Suspense fallback={<div className="text-slate-500 text-sm">Cargando catálogo...</div>}>
            <MarketplaceGrid searchParams={searchParams} />
          </Suspense>
        </section>
      </main>
    </div>
  );
}
