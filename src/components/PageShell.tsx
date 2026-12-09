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
    allowPendingWelcome = false,
}: {
    width: PageWidth;
    children: ReactNode;
    /** Clases extra del contenedor (p. ej. space-y-8) */
    className?: string;
    /**
     * Páginas que se pueden leer antes de aceptar la privacidad en /bienvenida
     * (textos legales y verificación pública): no se redirige allí.
     */
    allowPendingWelcome?: boolean;
}) {
    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar allowPendingWelcome={allowPendingWelcome} />
            </Suspense>

            {/* min-h: el pie empieza siempre por debajo de la primera pantalla. Si no,
                al llegar el contenido en streaming (más alto que su esqueleto) el pie
                saltaría hacia abajo y Lighthouse lo contaría como desplazamiento (CLS) */}
            <main id="main" tabIndex={-1} className="flex-1 min-h-[calc(100svh-4rem)] px-4 py-8 sm:py-10">
                <div className={`${WIDTH_CLASS[width]} ${className}`}>{children}</div>
            </main>

            <Footer />
        </div>
    );
}
