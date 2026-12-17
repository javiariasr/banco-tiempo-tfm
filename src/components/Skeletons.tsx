/**
 * Esqueletos de carga (Hito 5, 5.8): mientras llega el contenido en streaming
 * se muestra la forma de la página en lugar de «Cargando…». Así la página no
 * salta al cargar y se percibe más rápida. Nielsen n.º 1 (Visibilidad del
 * estado del sistema). Para el lector de pantalla, un único aviso de estado.
 */
const block = 'rounded-lg bg-slate-200/70 animate-pulse motion-reduce:animate-none';

function Status({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div role="status">
            <span className="sr-only">{label}</span>
            <div aria-hidden="true">{children}</div>
        </div>
    );
}

function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
    return <div className={`bg-white rounded-2xl border border-line p-5 space-y-3 ${className}`}>{children}</div>;
}

/** Rejilla de tarjetas del catálogo */
export function CatalogSkeleton({ label = 'Cargando el catálogo…' }: { label?: string }) {
    return (
        <Status label={label}>
            <div className={`${block} mb-6 h-12 w-full sm:w-96`} />
            <div className={`${block} mb-6 h-32 w-full`} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                    <Card key={i}>
                        <div className="flex gap-2">
                            <div className={`${block} h-6 w-14`} />
                            <div className={`${block} h-6 w-20`} />
                        </div>
                        <div className={`${block} h-6 w-4/5`} />
                        <div className={`${block} h-4 w-full`} />
                        <div className={`${block} h-4 w-2/3`} />
                        <div className="pt-4 mt-2 border-t border-slate-100">
                            <div className={`${block} h-4 w-1/2`} />
                        </div>
                    </Card>
                ))}
            </div>
        </Status>
    );
}

/** Ficha (servicio, petición, taller, intercambio o perfil público): contenido y columna lateral */
export function DetailSkeleton({ label }: { label: string }) {
    return (
        <Status label={label}>
            <div className="space-y-6">
                <div className={`${block} h-4 w-40`} />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <Card className="lg:col-span-2">
                        <div className={`${block} h-6 w-24`} />
                        <div className={`${block} h-8 w-3/4`} />
                        <div className={`${block} h-4 w-full`} />
                        <div className={`${block} h-4 w-full`} />
                        <div className={`${block} h-4 w-1/2`} />
                    </Card>
                    <Card>
                        <div className={`${block} h-6 w-1/2`} />
                        <div className={`${block} h-11 w-full`} />
                    </Card>
                </div>
            </div>
        </Status>
    );
}

/** Formulario dentro de su tarjeta */
export function FormSkeleton({ label = 'Cargando el formulario…' }: { label?: string }) {
    return (
        <Status label={label}>
            <Card className="sm:p-8 space-y-5">
                <div className={`${block} h-4 w-32`} />
                <div className={`${block} h-8 w-2/3`} />
                {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="space-y-2">
                        <div className={`${block} h-4 w-28`} />
                        <div className={`${block} h-11 w-full`} />
                    </div>
                ))}
            </Card>
        </Status>
    );
}

/** Página de listado: título y filas */
export function ListSkeleton({ label, rows = 4, withTitle = true }: { label: string; rows?: number; withTitle?: boolean }) {
    return (
        <Status label={label}>
            <div className="space-y-6">
                {withTitle && (
                    <div className="space-y-2">
                        <div className={`${block} h-8 w-64 max-w-full`} />
                        <div className={`${block} h-4 w-96 max-w-full`} />
                    </div>
                )}
                {Array.from({ length: rows }, (_, i) => (
                    <Card key={i}>
                        <div className={`${block} h-5 w-1/3`} />
                        <div className={`${block} h-4 w-2/3`} />
                    </Card>
                ))}
            </div>
        </Status>
    );
}

/** Ficha con cabecera de degradado (Hito 8): servicio, petición, taller y perfil público */
export function HeroDetailSkeleton({ label }: { label: string }) {
    const light = 'rounded-lg bg-white/20 animate-pulse motion-reduce:animate-none';
    return (
        <Status label={label}>
            <div className="space-y-6">
                <div className="hero-surface grid items-center gap-6 rounded-3xl p-5 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12 lg:p-12">
                    <div className="space-y-5">
                        <div className={`${light} h-9 w-44`} />
                        <div className={`${light} h-6 w-52`} />
                        <div className={`${light} h-16 w-full lg:h-24`} />
                        <div className={`${light} h-10 w-48`} />
                    </div>
                    <div className={`${light} mx-auto h-72 w-full max-w-md !rounded-3xl lg:max-w-sm`} />
                </div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <Card>
                        <div className={`${block} h-4 w-40`} />
                        <div className={`${block} h-4 w-full`} />
                        <div className={`${block} h-4 w-full`} />
                        <div className={`${block} h-4 w-1/2`} />
                    </Card>
                    <Card>
                        <div className={`${block} h-14 w-full`} />
                        <div className={`${block} h-4 w-2/3`} />
                    </Card>
                </div>
            </div>
        </Status>
    );
}
