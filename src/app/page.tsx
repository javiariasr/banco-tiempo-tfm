import { Suspense } from 'react';
import PageShell from '@/components/PageShell';
import HomeHero from '@/components/HomeHero';
import { MarketplaceGrid, type MarketplaceSearchParams } from './_marketplace/MarketplaceGrid';
import { CatalogSkeleton } from '@/components/Skeletons';
import SmartMatches from './_marketplace/SmartMatches';

/**
 * Portada con sesión: cabecera con buscador y saldo, recomendaciones y catálogo.
 * Sin cookie de sesión, src/proxy.ts sirve en su lugar /inicio-visitante,
 * cuya explicación del producto va en el HTML estático (Hito 5, M-01).
 */
export default function HomePage({ searchParams }: { searchParams: MarketplaceSearchParams }) {
  return (
    <PageShell width="list" className="space-y-8">
        <HomeHero />

        {/* Las recomendaciones (Hito 7.4) solo salen si hay algo y su altura varía:
            si llegaran después del catálogo, lo empujarían hacia abajo (CLS).
            Por eso los dos comparten esqueleto y aparecen a la vez. */}
        <Suspense fallback={<CatalogSkeleton />}>
          <SmartMatches />

          <section id="catalogo" aria-label="Catálogo" className="scroll-mt-20">
            <Suspense fallback={<CatalogSkeleton />}>
              <MarketplaceGrid searchParams={searchParams} showSearch={false} />
            </Suspense>
          </section>
        </Suspense>
    </PageShell>
  );
}
