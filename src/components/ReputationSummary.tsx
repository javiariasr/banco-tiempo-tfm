'use client';

import { useState, useTransition } from 'react';
import { summarizeProviderReputation } from '@/app/services/[id]/ai-reputation';
import { MIN_REVIEWS_FOR_AI_SUMMARY } from '@/lib/reputation';

/**
 * Resumen de opiniones generado con IA (Hito 5, S-06): solo a partir de 3
 * valoraciones y con un rótulo que habla del beneficio, no de la tecnología.
 */

export default function ReputationSummary({
    providerId,
    ratingCount,
}: {
    providerId: string;
    ratingCount: number;
}) {
    const [summary, setSummary] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    if (ratingCount < MIN_REVIEWS_FOR_AI_SUMMARY) {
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
        <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50/90 to-violet-50/90 border border-indigo-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                    <span aria-hidden="true">✨</span> Resumen de opiniones
                    <span className="text-xs font-medium text-indigo-800">(generado con IA)</span>
                </span>

                {!summary && (
                    <button
                        type="button"
                        onClick={handleSummarize}
                        disabled={isPending}
                        className="tap text-xs font-semibold bg-indigo-600 text-white px-3 py-1.5 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
                    >
                        {isPending ? 'Resumiendo opiniones…' : `Resumir ${ratingCount} opiniones`}
                    </button>
                )}
            </div>

            {summary && (
                <p aria-live="polite" className="text-sm text-indigo-950 leading-relaxed bg-white/80 p-3 rounded-lg border border-indigo-100/80">
                    {summary}
                </p>
            )}

            {error && <p role="alert" className="text-xs text-red-700 font-medium">{error}</p>}
        </div>
    );
}