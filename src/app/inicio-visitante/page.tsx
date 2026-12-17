import { Suspense } from 'react';
import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import VisitorLanding from '@/components/VisitorLanding';
import { MarketplaceGrid, type MarketplaceSearchParams } from '../_marketplace/MarketplaceGrid';
import { CatalogSkeleton } from '@/components/Skeletons';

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
        <PageShell width="list" className="space-y-8">
            <VisitorLanding />

            <section id="catalogo" aria-label="Catálogo" className="scroll-mt-20">
                <Suspense fallback={<CatalogSkeleton />}>
                    <MarketplaceGrid searchParams={searchParams} />
                </Suspense>
            </section>
        </PageShell>
    );
}
