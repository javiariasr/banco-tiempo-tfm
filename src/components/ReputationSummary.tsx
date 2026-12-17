'use client';

import { useState, useTransition } from 'react';
import { Sparkles } from 'lucide-react';
import { summarizeProviderReputation } from '@/app/services/[id]/ai-reputation';
import { MIN_REVIEWS_FOR_AI_SUMMARY } from '@/lib/reputation';

/**
 * Resumen de opiniones generado con IA (Hito 5, S-06): solo a partir de 3
 * valoraciones y con un rótulo que habla del beneficio, no de la tecnología.
 */

export default function ReputationSummary({
    providerId,
    ratingCount,
    signedIn,
}: {
    providerId: string;
    ratingCount: number;
    /** El resumen cuesta una petición a Gemini: solo con sesión (Hito 11.4) */
    signedIn: boolean;
}) {
    const [summary, setSummary] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    if (!signedIn || ratingCount < MIN_REVIEWS_FOR_AI_SUMMARY) {
        return null;
    }

    const handleSummarize = () => {
        setError(null);
        startTransition(async () => {
            const result = await summarizeProviderReputation(providerId);
            if (result.error) {
                setError(result.error);
            } else if (result.summary) {
                setSummary(result.summary);
            }
        });
    };

    return (
        <div className="p-4 rounded-2xl bg-brand-50 border border-brand-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-brand-950 flex flex-wrap items-center gap-1.5">
                    <Sparkles aria-hidden="true" className="size-4 shrink-0 text-violet-700" /> Resumen de opiniones
                    <span className="text-xs font-medium text-brand-800">(generado con IA)</span>
                </span>

                {!summary && (
                    <button
                        type="button"
                        onClick={handleSummarize}
                        disabled={isPending}
                        className="tap text-xs font-semibold bg-brand-600 text-white px-3 py-1.5 rounded-lg hover:bg-brand-700 disabled:opacity-50 transition cursor-pointer"
                    >
                        {isPending ? 'Resumiendo opiniones…' : `Resumir ${ratingCount} opiniones`}
                    </button>
                )}
            </div>

            {summary && (
                <p aria-live="polite" className="text-sm text-brand-950 leading-relaxed bg-white/80 p-3 rounded-lg border border-brand-100/80">
                    {summary}
                </p>
            )}

            {error && <p role="alert" className="text-xs text-red-700 font-medium">{error}</p>}
        </div>
    );
}