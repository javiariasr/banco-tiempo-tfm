'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronDown, Lightbulb, Pencil, RefreshCw, Send, Sparkles } from 'lucide-react';
import Alert from '@/components/Alert';
import { formatHours } from '@/lib/format';
import { SUGGESTION_HOURS, prefillHref, type ServiceSuggestion } from '@/lib/service-suggestions-shared';
import { loadServiceSuggestions, publishSuggestedService } from './suggestion-actions';

type Published = Record<string, { serviceId: string; already: boolean }>;

/**
 * «Empieza en 10 segundos» (Hito 7.1): tres ideas de servicio según el perfil,
 * cada una con «Publicar en 1 clic» y «Editar antes de publicar».
 *
 * - Abierto si la persona no tiene servicios activos; plegado si ya tiene.
 * - Las ideas se piden solo al abrir el bloque o al pulsar «Otras ideas», para
 *   no gastar cuota de Gemini en cada visita al perfil.
 */
export default function ServiceSuggestionsCard({ hasActiveServices }: { hasActiveServices: boolean }) {
    const [open, setOpen] = useState(!hasActiveServices);
    const [suggestions, setSuggestions] = useState<ServiceSuggestion[] | null>(null);
    const [source, setSource] = useState<'ai' | 'fallback' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [published, setPublished] = useState<Published>({});
    const [publishError, setPublishError] = useState<{ title: string; message: string } | null>(null);
    const [publishing, setPublishing] = useState<string | null>(null);
    const [isLoading, startLoading] = useTransition();
    const [, startPublishing] = useTransition();
    const seen = useRef<string[]>([]);
    const requested = useRef(false);

    const load = useCallback(() => {
        setError(null);
        startLoading(async () => {
            const result = await loadServiceSuggestions(seen.current);
            if ('error' in result) {
                setError(result.error);
                return;
            }
            seen.current = [...seen.current, ...result.suggestions.map((s) => s.title)];
            setSuggestions(result.suggestions);
            setSource(result.source);
            setPublishError(null);
        });
    }, []);

    // Primera carga: al abrir el bloque (o al montar, si ya viene abierto)
    useEffect(() => {
        if (open && !requested.current) {
            requested.current = true;
            load();
        }
    }, [open, load]);

    const publish = (s: ServiceSuggestion) => {
        setPublishError(null);
        setPublishing(s.title);
        startPublishing(async () => {
            const result = await publishSuggestedService(s);
            setPublishing(null);
            if (result.ok) {
                setPublished((p) => ({ ...p, [s.title]: { serviceId: result.serviceId, already: false } }));
            } else if (result.serviceId) {
                setPublished((p) => ({ ...p, [s.title]: { serviceId: result.serviceId!, already: true } }));
            } else {
                setPublishError({ title: s.title, message: result.error });
            }
        });
    };

    return (
        <details
            open={open}
            onToggle={(e) => setOpen(e.currentTarget.open)}
            className={`group rounded-2xl border shadow-2xs ${
                hasActiveServices ? 'bg-white border-slate-200' : 'bg-indigo-50/60 border-indigo-200'
            }`}
        >
            <summary className="tap flex cursor-pointer list-none items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
                <span className="flex items-start gap-3 min-w-0">
                    <span
                        aria-hidden="true"
                        className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white"
                    >
                        <Lightbulb className="size-5" />
                    </span>
                    <span className="min-w-0">
                        <span className="block text-base font-bold text-slate-900">
                            {hasActiveServices ? 'Ideas para otro servicio' : 'Empieza en 10 segundos'}
                        </span>
                        <span className="block text-sm text-slate-600">
                            {hasActiveServices
                                ? 'Ideas según tu perfil, listas para publicar.'
                                : 'Aún no ofreces ningún servicio. Aquí tienes ideas según tu perfil: publícalas en 1 clic.'}
                        </span>
                    </span>
                </span>
                <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
            </summary>

            <div className="space-y-4 px-5 pb-5">
                {error && <Alert variant="error">{error}</Alert>}

                {isLoading && (
                    <div role="status" className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <span className="sr-only">Buscando ideas según tu perfil…</span>
                        {[0, 1, 2].map((i) => (
                            <div key={i} aria-hidden="true" className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
                        ))}
                    </div>
                )}

                {!isLoading && suggestions && (
                    <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {suggestions.map((s) => {
                            const done = published[s.title];
                            const isPublishing = publishing === s.title;
                            return (
                                <li key={s.title} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 min-w-0">
                                    <div className="space-y-1.5 min-w-0">
                                        <p className="text-xs font-medium text-slate-500">
                                            {s.category} · {formatHours(SUGGESTION_HOURS)} · En línea
                                        </p>
                                        <h3 className="text-sm font-bold text-slate-900 break-words">{s.title}</h3>
                                        <p className="text-sm text-slate-600 break-words">{s.description}</p>
                                    </div>

                                    <div className="mt-auto space-y-2">
                                        {done ? (
                                            <p role="status" className="flex items-start gap-1.5 text-sm text-emerald-700">
                                                <CheckCircle2 aria-hidden="true" className="size-4 mt-0.5 shrink-0" />
                                                <span>
                                                    {done.already ? 'Ya lo tenías publicado.' : '¡Publicado!'}{' '}
                                                    <Link href={`/services/${done.serviceId}`} className="font-semibold underline">
                                                        Ver servicio
                                                    </Link>
                                                </span>
                                            </p>
                                        ) : (
                                            <>
                                                {publishError?.title === s.title && (
                                                    <p role="alert" className="text-sm text-red-700">
                                                        {publishError.message}
                                                    </p>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => publish(s)}
                                                    disabled={publishing !== null}
                                                    className="tap w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60 cursor-pointer"
                                                >
                                                    <Send aria-hidden="true" className="size-4" />
                                                    {isPublishing ? 'Publicando…' : 'Publicar en 1 clic'}
                                                </button>
                                                <Link
                                                    href={prefillHref(s)}
                                                    className="tap w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                                                >
                                                    <Pencil aria-hidden="true" className="size-4" />
                                                    Editar antes de publicar
                                                </Link>
                                            </>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}

                {!isLoading && (suggestions || error) && (
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            {source === 'ai' ? (
                                <>
                                    <Sparkles aria-hidden="true" className="size-3.5" /> Propuestas por IA a partir de tu centro y tu bio.
                                </>
                            ) : source === 'fallback' ? (
                                'Ideas habituales según tu centro. Completa tu bio para afinarlas.'
                            ) : null}
                        </p>
                        <button
                            type="button"
                            onClick={load}
                            disabled={publishing !== null}
                            className="tap inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-60 cursor-pointer"
                        >
                            <RefreshCw aria-hidden="true" className="size-4" />
                            Otras ideas
                        </button>
                    </div>
                )}
            </div>
        </details>
    );
}
