import { Suspense, type ReactNode } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

/**
 * Estructura común de las páginas (Hito 5, G-12 y G-14): barra superior,
 * contenido principal con uno de los tres anchos con nombre y pie de página.
 *
 * - form: formularios (42rem) · detail: fichas, sala y perfil (56rem)
 * - list: catálogo, listados, impacto y moderación (72rem, el de la barra)
 */
export type PageWidth = 'form' | 'detail' | 'list';

const WIDTH_CLASS: Record<PageWidth, string> = {
    form: 'container-form',
    detail: 'container-detail',
    list: 'container-list',
};

export default function PageShell({
    width,
    children,
    className = '',
}: {
    width: PageWidth;
    children: ReactNode;
    /** Clases extra del contenedor (p. ej. space-y-8) */
    className?: string;
}) {
    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="flex-1 px-4 py-8 sm:py-10">
                <div className={`${WIDTH_CLASS[width]} ${className}`}>{children}</div>
            </main>

            <Footer />
        </div>
    );
}
