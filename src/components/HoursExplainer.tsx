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
            <div
                id={popoverId}
                popover="auto"
                role="dialog"
                aria-label="Cómo funcionan las horas"
                className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xl backdrop:bg-slate-900/30"
            >
                <p className="text-base font-bold text-slate-900">⏱️ Cómo funcionan las horas</p>
                <ol className="mt-3 space-y-2.5 text-sm text-slate-700">
                    <li>
                        <strong>1. Al pedir un servicio</strong> reservamos sus horas de tu saldo. Siguen siendo tuyas: aparecen como{' '}
                        <em>reservadas</em>.
                    </li>
                    <li>
                        <strong>2. Solo se pagan</strong> cuando confirmas que el servicio se ha hecho.
                    </li>
                    <li>
                        <strong>3. Si se cancela</strong>, las horas vuelven a tu saldo disponible.
                    </li>
                </ol>
                <p className="mt-3 text-xs text-slate-600">
                    Si hay un problema, puedes abrir una incidencia: las horas quedan congeladas hasta que la moderación lo
                    revise.
                </p>
                <button
                    type="button"
                    popoverTarget={popoverId}
                    popoverTargetAction="hide"
                    className="tap mt-4 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600 cursor-pointer"
                >
                    Entendido
                </button>
            </div>
        </>
    );
}
