'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing, CheckCircle2, Copy, ExternalLink, Moon, Send } from 'lucide-react';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import {
    QUIET_MAX_HOURS,
    TELEGRAM_LINK_MINUTES,
    calculateQuietDurationHours,
    formatHourLabel,
    validateQuietHours,
} from '@/lib/telegram-shared';
import { generateTelegramLinkToken, unlinkTelegram, updateTelegramPreferences } from './telegram-actions';

export type TelegramCardProps = {
    available: boolean;
    simulated: boolean;
    linked: boolean;
    notifyEvents: boolean;
    weeklyDigest: boolean;
    quietStart: number | null;
    quietEnd: number | null;
};

const HOURS = Array.from({ length: 24 }, (_, h) => h);

/**
 * «Avisos en Telegram» en /profile (Hito 7.5): vincular sin dar el teléfono,
 * preferencias, horas de silencio (como mucho 12 h) y desvincular.
 */
export default function TelegramCard(props: TelegramCardProps) {
    return (
        <section
            aria-labelledby="telegram-title"
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4"
        >
            <div className="flex items-start gap-3">
                <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white"
                >
                    <Send className="size-4" />
                </span>
                <div className="min-w-0">
                    <h2 id="telegram-title" className="flex flex-wrap items-center gap-2 text-base font-bold text-slate-900">
                        Avisos en Telegram
                        {props.linked && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                                Telegram conectado
                            </span>
                        )}
                    </h2>
                    <p className="text-sm text-slate-600">
                        Recibe los avisos en tu móvil y acepta solicitudes o elige horarios con un botón, sin abrir la web.
                    </p>
                </div>
            </div>

            {!props.available ? (
                <Alert variant="info">Telegram no está disponible en este servidor.</Alert>
            ) : props.linked ? (
                <Preferences {...props} />
            ) : (
                <Connect simulated={props.simulated} />
            )}
        </section>
    );
}

function Connect({ simulated }: { simulated: boolean }) {
    const router = useRouter();
    const [link, setLink] = useState<{ url: string; token: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const connect = () => {
        setError(null);
        // La ventana se abre en el mismo clic (si no, el navegador la bloquea) y
        // se le pone la dirección cuando llega el enlace
        const win = simulated ? null : window.open('about:blank', '_blank');
        startTransition(async () => {
            const result = await generateTelegramLinkToken();
            if ('error' in result) {
                win?.close();
                setError(result.error);
                return;
            }
            setLink(result);
            if (win) win.location.href = result.url;
        });
    };

    if (link) {
        return (
            <div className="space-y-3">
                <p className="text-sm text-slate-700">
                    Esperando a que pulses <strong>Iniciar</strong> en Telegram… El enlace dura {TELEGRAM_LINK_MINUTES} minutos.
                </p>
                {simulated && (
                    <Alert variant="info">
                        <span className="block font-semibold">Modo simulado (sin bot configurado)</span>
                        <span className="block break-all">
                            Para probarlo: <code>npm run telegram:simulate -- start {link.token}</code>
                        </span>
                    </Alert>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                    <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tap inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        <ExternalLink aria-hidden="true" className="size-4" />
                        Abrir Telegram otra vez
                    </a>
                    <button
                        type="button"
                        onClick={() => router.refresh()}
                        className="tap inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 cursor-pointer"
                    >
                        Ya lo he hecho
                    </button>
                </div>
                {!simulated && <ManualLink url={link.url} token={link.token} />}
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {error && <Alert variant="error">{error}</Alert>}
            <button
                type="button"
                onClick={connect}
                disabled={isPending}
                className="tap w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
            >
                <Send aria-hidden="true" className="size-4" />
                {isPending ? 'Preparando el enlace…' : 'Conectar con Telegram (sin dar tu teléfono)'}
            </button>
            <p className="text-xs text-slate-500">
                Solo guardamos el identificador del chat, nunca tu número. Puedes desconectarlo cuando quieras.
            </p>
        </div>
    );
}

/** Para quien usa Telegram Web: el enlace t.me solo abre la aplicación instalada */
function ManualLink({ url, token }: { url: string; token: string }) {
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
    const bot = new URL(url).pathname.slice(1);
    const command = `/start ${token}`;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(command);
            setCopyState('copied');
        } catch {
            // Sin HTTPS (p. ej. por la IP de la red local) no hay portapapeles
            setCopyState('failed');
        }
    };

    return (
        <details className="rounded-lg border border-slate-200 bg-slate-50 px-4">
            <summary className="cursor-pointer py-3 text-sm font-medium text-slate-800">
                ¿No se abre Telegram o usas Telegram Web?
            </summary>
            <div className="space-y-3 pb-4 text-sm text-slate-700">
                <ol className="list-decimal space-y-1 pl-5">
                    <li>
                        En Telegram, busca <strong className="break-all">@{bot}</strong> y abre el chat.
                    </li>
                    <li>Si aparece el botón «Iniciar», púlsalo.</li>
                    <li>Copia este mensaje y envíaselo:</li>
                </ol>
                <code className="block select-all break-all rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-900">
                    {command}
                </code>
                <button
                    type="button"
                    onClick={copy}
                    className="tap inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 sm:w-auto cursor-pointer"
                >
                    <Copy aria-hidden="true" className="size-4" />
                    {copyState === 'copied' ? 'Mensaje copiado' : 'Copiar mensaje'}
                </button>
                <p role="status" className="text-xs text-slate-600">
                    {copyState === 'copied' && 'Pégalo en el chat del bot y envíalo.'}
                    {copyState === 'failed' && 'No se ha podido copiar. Selecciona el mensaje y cópialo a mano.'}
                </p>
                <p className="text-xs text-slate-600">
                    No lo compartas: quien lo envíe conectaría su Telegram a tu cuenta.
                </p>
            </div>
        </details>
    );
}

function Preferences(props: TelegramCardProps) {
    const baseId = useId();
    const [notifyEvents, setNotifyEvents] = useState(props.notifyEvents);
    const [weeklyDigest, setWeeklyDigest] = useState(props.weeklyDigest);
    const [quietEnabled, setQuietEnabled] = useState(props.quietStart !== null && props.quietEnd !== null);
    const [quietStart, setQuietStart] = useState(props.quietStart ?? 22);
    const [quietEnd, setQuietEnd] = useState(props.quietEnd ?? 8);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const [isPending, startTransition] = useTransition();

    const duration = calculateQuietDurationHours(quietStart, quietEnd);
    const check = validateQuietHours(quietStart, quietEnd);
    const quietInvalid = quietEnabled && !check.ok;

    const save = (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        if (quietInvalid) return;
        startTransition(async () => {
            const result = await updateTelegramPreferences({ notifyEvents, weeklyDigest, quietEnabled, quietStart, quietEnd });
            setMessage(result.ok ? { ok: true, text: 'Preferencias guardadas.' } : { ok: false, text: result.error });
        });
    };

    const checkboxRow = (id: string, checked: boolean, onChange: (v: boolean) => void, label: string, hint: string) => (
        <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
            <input
                id={id}
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-indigo-600"
            />
            <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">{label}</span>
                <span className="block text-xs text-slate-600">{hint}</span>
            </span>
        </label>
    );

    const selectClass =
        'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400';

    return (
        <div className="space-y-4">
            {props.simulated && (
                <Alert variant="info">Modo simulado: los mensajes se escriben en la consola del servidor en lugar de enviarse.</Alert>
            )}
            <form onSubmit={save} className="space-y-3">
                {checkboxRow(
                    `${baseId}-events`,
                    notifyEvents,
                    setNotifyEvents,
                    'Avisos y acciones rápidas',
                    'Solicitudes, mensajes, horarios… con botones para responder desde Telegram.'
                )}
                {checkboxRow(
                    `${baseId}-digest`,
                    weeklyDigest,
                    setWeeklyDigest,
                    'Resumen semanal',
                    'Los lunes, ideas de tu campus que encajan contigo.'
                )}

                <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
                    <legend className="sr-only">Horas de silencio</legend>
                    <label htmlFor={`${baseId}-quiet`} className="flex cursor-pointer items-start gap-3">
                        <input
                            id={`${baseId}-quiet`}
                            type="checkbox"
                            checked={quietEnabled}
                            onChange={(e) => setQuietEnabled(e.target.checked)}
                            className="mt-0.5 size-5 shrink-0 accent-indigo-600"
                        />
                        <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                                <Moon aria-hidden="true" className="size-4" />
                                Horas de silencio (no molestar)
                            </span>
                            <span className="block text-xs text-slate-600">
                                En esa franja no te enviaremos nada; los avisos seguirán en la campana. Como mucho {QUIET_MAX_HOURS} horas.
                            </span>
                        </span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor={`${baseId}-from`} className="block text-xs font-medium text-slate-700 mb-1">
                                Desde
                            </label>
                            <select
                                id={`${baseId}-from`}
                                value={quietStart}
                                disabled={!quietEnabled}
                                onChange={(e) => setQuietStart(Number(e.target.value))}
                                aria-describedby={`${baseId}-duration`}
                                className={selectClass}
                            >
                                {HOURS.map((h) => (
                                    <option key={h} value={h}>
                                        {formatHourLabel(h)}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor={`${baseId}-to`} className="block text-xs font-medium text-slate-700 mb-1">
                                Hasta
                            </label>
                            <select
                                id={`${baseId}-to`}
                                value={quietEnd}
                                disabled={!quietEnabled}
                                onChange={(e) => setQuietEnd(Number(e.target.value))}
                                aria-describedby={`${baseId}-duration`}
                                aria-invalid={quietInvalid}
                                className={selectClass}
                            >
                                {HOURS.map((h) => (
                                    <option key={h} value={h}>
                                        {formatHourLabel(h)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    {quietEnabled && (
                        <p
                            id={`${baseId}-duration`}
                            aria-live="polite"
                            className={`text-xs ${quietInvalid ? 'font-semibold text-red-700' : 'text-slate-600'}`}
                        >
                            {check.ok
                                ? `${duration} ${duration === 1 ? 'hora' : 'horas'} de silencio, de ${formatHourLabel(quietStart)} a ${formatHourLabel(quietEnd)} (hora de Madrid).`
                                : check.error}
                        </p>
                    )}
                </fieldset>

                {message && <Alert variant={message.ok ? 'success' : 'error'}>{message.text}</Alert>}

                <button
                    type="submit"
                    disabled={isPending || quietInvalid}
                    className="tap w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60 cursor-pointer"
                >
                    <BellRing aria-hidden="true" className="size-4" />
                    {isPending ? 'Guardando…' : 'Guardar preferencias'}
                </button>
            </form>

            <form action={unlinkTelegram} className="border-t border-slate-100 pt-3">
                <SubmitButton
                    pendingLabel="Desconectando…"
                    className="tap text-sm font-medium text-red-700 underline hover:text-red-900 cursor-pointer"
                >
                    Desvincular Telegram
                </SubmitButton>
            </form>
        </div>
    );
}
