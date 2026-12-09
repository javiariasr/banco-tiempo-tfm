import Link from 'next/link';
import PageShell from '@/components/PageShell';

/**
 * Página 404 en castellano (Hito 5, G-06). Se muestra con direcciones que no
 * existen y cuando una página llama a notFound() (servicio borrado, enlace mal
 * copiado...). Mantiene la barra de navegación para no dejar a nadie sin salida.
 */
export default function NotFound() {
    return (
        <PageShell width="form">
            <div className="max-w-md mx-auto text-center space-y-4">
                <p className="text-5xl" aria-hidden="true">
                    ⏳
                </p>
                <h1 className="text-2xl font-bold text-slate-900">No encontramos esta página</h1>
                <p className="text-sm text-slate-600">
                    Puede que el servicio o el intercambio ya no esté disponible, o que el enlace esté incompleto.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                    <Link
                        href="/"
                        className="tap bg-slate-900 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-600 transition"
                    >
                        Volver al marketplace
                    </Link>
                    <Link
                        href="/exchanges"
                        className="tap border border-slate-300 bg-white text-slate-800 px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-50 transition"
                    >
                        Mis intercambios
                    </Link>
                </div>
            </div>
        </PageShell>
    );
}
