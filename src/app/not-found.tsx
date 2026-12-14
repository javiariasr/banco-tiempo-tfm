import Link from 'next/link';
import { LogoMark } from '@/components/Logo';
import PageShell from '@/components/PageShell';
import { buttonClass } from '@/components/ui/button';

/**
 * Página 404 en castellano (Hito 5, G-06). Se muestra con direcciones que no
 * existen y cuando una página llama a notFound() (servicio borrado, enlace mal
 * copiado...). Mantiene la barra de navegación para no dejar a nadie sin salida.
 */
export default function NotFound() {
    return (
        <PageShell width="form">
            <div className="max-w-md mx-auto rounded-3xl border border-line bg-white p-6 sm:p-10 shadow-card text-center space-y-4">
                <LogoMark className="mx-auto" />
                <h1 className="text-2xl font-extrabold tracking-tight text-ink">No encontramos esta página</h1>
                <p className="text-sm text-slate-600">
                    Puede que el servicio o el intercambio ya no esté disponible, o que el enlace esté incompleto.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                    <Link
                        href="/"
                        className={buttonClass('primary')}
                    >
                        Volver al catálogo
                    </Link>
                    <Link
                        href="/exchanges"
                        className={buttonClass('secondary')}
                    >
                        Mis intercambios
                    </Link>
                </div>
            </div>
        </PageShell>
    );
}
