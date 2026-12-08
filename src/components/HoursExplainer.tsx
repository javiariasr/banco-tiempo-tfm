/**
 * Botón «¿Cómo funcionan las horas?» con la explicación en un popover nativo
 * (Hito 5, G-03 y S-02). Funciona con el dedo y con el teclado, sin JavaScript
 * propio y sin depender del hover (a diferencia de un title).
 * Nielsen n.º 10 (Ayuda en contexto).
 */
export default function HoursExplainer({ id, label = '¿Cómo funcionan las horas?' }: { id: string; label?: string }) {
    const popoverId = `hours-explainer-${id}`;
    return (
        <>
            <button
                type="button"
                popoverTarget={popoverId}
                className="tap-area text-xs font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900 cursor-pointer"
            >
                {label}
            </button>
            {/* Solo contenido «de frase» (span): el botón se usa dentro de párrafos y un
                div o un ol ahí dentro sería HTML inválido (y rompe la hidratación). */}
            <span
                id={popoverId}
                popover="auto"
                role="dialog"
                aria-label="Cómo funcionan las horas"
                className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xl backdrop:bg-slate-900/30 whitespace-normal"
            >
                <span className="block text-base font-bold text-slate-900">⏱️ Cómo funcionan las horas</span>
                <span role="list" className="mt-3 block space-y-2.5 text-sm text-slate-700">
                    <span role="listitem" className="block">
                        <strong>1. Al pedir un servicio</strong> reservamos sus horas de tu saldo. Siguen siendo tuyas: aparecen como{' '}
                        <em>reservadas</em>.
                    </span>
                    <span role="listitem" className="block">
                        <strong>2. Solo se pagan</strong> cuando confirmas que el servicio se ha hecho.
                    </span>
                    <span role="listitem" className="block">
                        <strong>3. Si se cancela</strong>, las horas vuelven a tu saldo disponible.
                    </span>
                </span>
                <span className="mt-3 block text-xs text-slate-600">
                    Si hay un problema, puedes abrir una incidencia: las horas quedan congeladas hasta que la moderación lo
                    revise.
                </span>
                <button
                    type="button"
                    popoverTarget={popoverId}
                    popoverTargetAction="hide"
                    className="tap mt-4 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600 cursor-pointer"
                >
                    Entendido
                </button>
            </span>
        </>
    );
}
