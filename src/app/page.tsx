import { Suspense } from 'react';
import PageShell from '@/components/PageShell';
import HomeHero from '@/components/HomeHero';
import { MarketplaceGrid, type MarketplaceSearchParams } from './_marketplace/MarketplaceGrid';
import { CatalogSkeleton } from '@/components/Skeletons';
import SmartMatches from './_marketplace/SmartMatches';

/**
 * Portada con sesión: saludo con el saldo y el catálogo arriba.
 * Sin cookie de sesión, src/proxy.ts sirve en su lugar /inicio-visitante,
 * cuya explicación del producto va en el HTML estático (Hito 5, M-01).
 */
export default function HomePage({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  return (
    <PageShell width="list" className="space-y-8">
        {/* Portada con sesión: título estático y saludo con el saldo (Hito 5, M-01) */}
        <HomeHero />

        {/* Recomendaciones y cadena de intercambio (Hito 7.4): solo si hay algo */}
        <Suspense fallback={null}>
          <SmartMatches />
        </Suspense>

        <section id="catalogo" aria-label="Catálogo" className="scroll-mt-20">
          <Suspense fallback={<CatalogSkeleton />}>
            <MarketplaceGrid searchParams={searchParams} />
          </Suspense>
        </section>
    </PageShell>
  );
}
