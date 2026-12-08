'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';
import { computeWorkshopSplit, formatHours, WORKSHOP_LIMITS } from '@/lib/workshop-rules';
import { createWorkshop } from '../actions';
import SubmitButton from '@/components/SubmitButton';

const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500';

const L = WORKSHOP_LIMITS;
const DURATIONS = Array.from({ length: (L.maxDuration - L.minDuration) * 2 + 1 }, (_, i) => L.minDuration + i * 0.5);
const PLACES = Array.from({ length: L.maxParticipants - L.minParticipants + 1 }, (_, i) => L.minParticipants + i);

const emptySubscribe = () => () => {};

/** Fecha en formato de <input type="datetime-local"> en la hora del navegador. */
function toLocalInputValue(date: Date): string {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function WorkshopForm({ categories }: { categories: string[] }) {
    // Fecha mínima: ahora + la antelación exigida, leída en el navegador (con su
    // zona horaria). En el servidor no hay mínimo; el servidor valida igualmente.
    const minDate =
        useSyncExternalStore(
            emptySubscribe,
            () => toLocalInputValue(new Date(Date.now() + L.minLeadMinutes * 60_000)),
            () => ''
        ) || undefined;
    const [duration, setDuration] = useState(1.5);
    const [places, setPlaces] = useState(10);
    const [localDate, setLocalDate] = useState('');

    // datetime-local está en la hora del navegador: se envía en ISO (UTC) al servidor
    const parsed = localDate ? new Date(localDate) : null;
    const isoValue = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : '';

    const full = computeWorkshopSplit(duration, places);

    return (
        <form action={createWorkshop} className="space-y-5">
            <input type="hidden" name="scheduledAtIso" value={isoValue} />

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="title">
                    Título del taller
                </label>
                <input
                    id="title"
                    name="title"
                    type="text"
                    required
                    minLength={5}
                    maxLength={100}
                    placeholder="Ej. Introducción a Git y GitHub en 90 minutos"
                    className={inputClass}
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="description">
                    ¿Qué se aprenderá?
                </label>
                <textarea
                    id="description"
                    name="description"
                    required
                    minLength={15}
                    maxLength={1500}
                    rows={5}
                    placeholder="Contenido, nivel, qué deben traer los asistentes..."
                    className={inputClass}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="category">
                        Categoría
                    </label>
                    <select id="category" name="category" defaultValue={categories[0]} className={inputClass}>
                        {categories.map((cat) => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="modality">
                        Modalidad
                    </label>
                    <select id="modality" name="modality" defaultValue="ONLINE" className={inputClass}>
                        <option value="ONLINE">💻 Online</option>
                        <option value="IN_PERSON">📍 Presencial</option>
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="durationHours">
                        Duración (lo que paga cada asistente)
                    </label>
                    <select
                        id="durationHours"
                        name="durationHours"
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className={inputClass}
                    >
                        {DURATIONS.map((h) => (
                            <option key={h} value={h}>
                                {formatHours(h)}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="maxParticipants">
                        Plazas
                    </label>
                    <select
                        id="maxParticipants"
                        name="maxParticipants"
                        value={places}
                        onChange={(e) => setPlaces(Number(e.target.value))}
                        className={inputClass}
                    >
                        {PLACES.map((n) => (
                            <option key={n} value={n}>
                                {n} plazas
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="scheduledAt">
                    Fecha y hora de inicio
                </label>
                <input
                    id="scheduledAt"
                    name="scheduledAt"
                    type="datetime-local"
                    required
                    min={minDate}
                    value={localDate}
                    onChange={(e) => setLocalDate(e.target.value)}
                    className={`${inputClass} min-h-11 appearance-none`}
                />
                <p className="text-xs text-slate-500 mt-1">
                    Con al menos {L.minLeadMinutes} minutos de antelación. Las reservas se cierran al empezar.
                </p>
            </div>

            {/* Resumen en una frase con las cifras que ha elegido */}
            <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-4 text-sm text-indigo-950">
                <p>
                    Cada asistente pagará <strong>{formatHours(duration)}</strong>. Si se llenan las{' '}
                    <strong>{places} plazas</strong>, se pagarán <strong>{formatHours(full.paidTotal)}</strong> en
                    total: <strong>{formatHours(full.providerTotal)} para ti</strong> y{' '}
                    <strong>{formatHours(full.fundTotal)} para el Fondo Comunitario</strong>.
                </p>
                <p className="text-xs text-indigo-800 mt-1.5">
                    Cobras cuando cada asistente confirma, después del taller. Publicar no te cuesta horas.
                </p>
            </div>

            <CommunityFundExplainer durationHours={duration} maxParticipants={places} />

            <div className="pt-2 flex justify-end gap-3">
                <Link
                    href="/?tab=workshops"
                    className="tap px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                    Cancelar
                </Link>
                <SubmitButton
                    pendingLabel="Publicando…"
                    className="tap bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
                >
                    Publicar taller
                </SubmitButton>
            </div>
        </form>
    );
}
