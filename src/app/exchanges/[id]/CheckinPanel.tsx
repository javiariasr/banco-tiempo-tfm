'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { MapPin, QrCode, RefreshCw } from 'lucide-react';
import Alert from '@/components/Alert';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';
import { CHECKIN_CODE_LENGTH } from '@/lib/checkin-shared';
import {
    confirmCheckinByCode,
    generateCheckin,
    type CheckinConfirmState,
    type CheckinQrState,
} from './checkin-actions';

/**
 * Cierre presencial con QR (Hito 6.5) en la sala del intercambio.
 *
 * Es un camino rápido y opcional: «Confirmar entrega y pagar» sigue estando.
 * Su valor es dejar constancia de que la sesión se hizo en persona, sin que
 * nadie tenga que acordarse de entrar luego a confirmar.
 */
const timeFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

export function ProviderCheckin({ exchangeId, otherName }: { exchangeId: string; otherName: string }) {
    const [state, formAction] = useActionState<CheckinQrState>(generateCheckin.bind(null, exchangeId), {
        status: 'idle',
    });
    const [copied, setCopied] = useState(false);
    const qrRef = useRef<HTMLDivElement>(null);

    // En el móvil el QR queda por debajo de la primera pantalla: se lleva a la
    // vista para poder enseñarlo sin buscarlo
    useEffect(() => {
        if (state.status === 'ready') qrRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [state]);

    return (
        <section
            aria-labelledby="checkin-title"
            className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3"
        >
            <h2 id="checkin-title" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MapPin aria-hidden="true" className="size-4 text-emerald-700" />
                Cierre presencial rápido
            </h2>

            {state.status !== 'ready' ? (
                <>
                    <p className="text-sm text-slate-700">
                        Al terminar la sesión, muestra a {otherName} un QR desde tu móvil. Al escanearlo confirmará el
                        intercambio y quedará constancia de que se hizo en persona.
                    </p>
                    {state.status === 'error' && <Alert variant="error">{state.message}</Alert>}
                    <form action={formAction}>
                        <SubmitButton
                            pendingLabel="Generando…"
                            className="tap inline-flex items-center gap-2 bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-emerald-800 transition cursor-pointer"
                        >
                            <QrCode aria-hidden="true" className="size-4" />
                            Mostrar QR de cierre
                        </SubmitButton>
                    </form>
                </>
            ) : (
                <div className="space-y-3">
                    <p className="text-sm text-slate-700">
                        Pide a {otherName} que lo escanee con la cámara del móvil o que escriba el código en su página
                        del intercambio.
                    </p>
                    <div ref={qrRef} className="flex flex-col items-center gap-3 rounded-xl bg-white p-4 border border-slate-200">
                        <div
                            role="img"
                            aria-label="Código QR para confirmar el intercambio"
                            className="size-56 [&_svg]:size-full"
                            dangerouslySetInnerHTML={{ __html: state.qrSvg }}
                        />
                        <p className="text-center">
                            <span className="block text-xs text-slate-600">Código</span>
                            <span className="font-mono text-2xl font-bold tracking-[0.3em] text-slate-900">
                                {state.code}
                            </span>
                        </p>
                        <p className="text-xs text-slate-600">
                            Válido hasta las {timeFormat.format(new Date(state.expiresAt))}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={async () => {
                                await navigator.clipboard.writeText(state.url);
                                setCopied(true);
                            }}
                            className="tap px-4 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                            {copied ? 'Enlace copiado' : 'Copiar enlace'}
                        </button>
                        <form action={formAction}>
                            <SubmitButton
                                pendingLabel="Generando…"
                                className="tap inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                            >
                                <RefreshCw aria-hidden="true" className="size-4" />
                                Generar otro
                            </SubmitButton>
                        </form>
                    </div>
                    <span role="status" className="sr-only">
                        Código de cierre generado: {state.code.split('').join(' ')}
                    </span>
                </div>
            )}
        </section>
    );
}

export function RequesterCheckin({
    exchangeId,
    otherName,
    hoursLabel,
}: {
    exchangeId: string;
    otherName: string;
    hoursLabel: string;
}) {
    const [state, formAction] = useActionState<CheckinConfirmState, FormData>(
        confirmCheckinByCode.bind(null, exchangeId),
        {}
    );
    const [code, setCode] = useState('');

    return (
        <section
            aria-labelledby="checkin-title"
            className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3"
        >
            <h2 id="checkin-title" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MapPin aria-hidden="true" className="size-4 text-emerald-700" />
                ¿Estáis juntos? Cierre presencial
            </h2>
            <p className="text-sm text-slate-700">
                Escanea con la cámara el QR que te muestre {otherName} o escribe aquí su código.
            </p>
            <form action={formAction} className="space-y-3">
                {state.error && <Alert variant="error">{state.error}</Alert>}
                <div>
                    <label htmlFor="checkin-code" className="block text-sm font-medium text-slate-800 mb-1">
                        Código de cierre
                    </label>
                    <input
                        id="checkin-code"
                        name="code"
                        type="text"
                        inputMode="text"
                        autoComplete="one-time-code"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={CHECKIN_CODE_LENGTH + 2}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        aria-invalid={state.error ? true : undefined}
                        className="w-44 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-lg tracking-[0.25em] uppercase focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                </div>
                <ConfirmButton
                    tone="primary"
                    disabled={code.replace(/[\s-]/g, '').length !== CHECKIN_CODE_LENGTH}
                    className="text-sm font-semibold px-4 py-2 rounded-lg"
                    question={`¿Confirmas que la sesión con ${otherName} se ha hecho? Se le pagarán las horas reservadas (${hoursLabel}) y no se puede deshacer.`}
                    confirmLabel="Sí, confirmar y pagar"
                    pendingLabel="Pagando…"
                >
                    Confirmar en persona
                </ConfirmButton>
            </form>
        </section>
    );
}
