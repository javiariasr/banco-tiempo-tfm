'use client';

import { useActionState, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';
import { computeWorkshopSplit, formatHours, WORKSHOP_LIMITS } from '@/lib/workshop-rules';
import { createWorkshop } from '../actions';
import SubmitButton from '@/components/SubmitButton';
import Alert from '@/components/Alert';
import { CharCount, FieldError, ModalityField, describedBy, fieldClass, useFocusFirstError, submitWithoutReset } from '@/components/FormField';
import { SERVICE_LIMITS } from '@/lib/service-form';
import type { WorkshopField, WorkshopFormState } from '@/lib/workshop-form';

/**
 * Formulario de taller (Hito 5, bloque 5.7). Igual que el de servicios: todos
 * los campos controlados, así que si el servidor rechaza algo lo escrito se
 * conserva, cada campo muestra su error y el foco va al primero.
 */
const FIELD_ORDER: readonly WorkshopField[] = [
    'title',
    'description',
    'category',
    'durationHours',
    'maxParticipants',
    'modality',
    'scheduledAt',
];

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
    const [state, formAction, isPending] = useActionState<WorkshopFormState, FormData>(createWorkshop, { errors: {} });
    const errors = state.errors;
    const formRef = useRef<HTMLFormElement>(null);
    useFocusFirstError(formRef, errors, FIELD_ORDER);
    const aria = (field: WorkshopField, hint?: string) => ({
        'aria-invalid': Boolean(errors[field]),
        'aria-describedby': describedBy('workshop', field, Boolean(errors[field]), hint),
    });

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState(categories[0]);
    const [modality, setModality] = useState<string>('ONLINE');
    const [duration, setDuration] = useState(1.5);
    const [places, setPlaces] = useState(10);
    const [localDate, setLocalDate] = useState('');

    // datetime-local está en la hora del navegador: se envía en ISO (UTC) al servidor
    const parsed = localDate ? new Date(localDate) : null;
    const isoValue = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : '';

    const full = computeWorkshopSplit(duration, places);

    return (
        <form ref={formRef} onSubmit={submitWithoutReset(formAction)} className="space-y-5">
            {state.message && <Alert variant="error">{state.message}</Alert>}
            <input type="hidden" name="scheduledAtIso" value={isoValue} />

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-title">
                    Título del taller
                </label>
                <input
                    id="workshop-title"
                    name="title"
                    type="text"
                    required
                    minLength={SERVICE_LIMITS.titleMin}
                    maxLength={SERVICE_LIMITS.titleMax}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Introducción a Git y GitHub en 90 minutos"
                    className={fieldClass(Boolean(errors.title))}
                    {...aria('title', 'workshop-title-count')}
                />
                <CharCount id="workshop-title-count" length={title.length} max={SERVICE_LIMITS.titleMax} />
                <FieldError id="workshop-title-error" message={errors.title} />
            </div>

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-description">
                    ¿Qué se aprenderá?
                </label>
                <textarea
                    id="workshop-description"
                    name="description"
                    required
                    minLength={SERVICE_LIMITS.descriptionMin}
                    maxLength={SERVICE_LIMITS.descriptionMax}
                    rows={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Contenido, nivel, qué deben traer los asistentes..."
                    className={fieldClass(Boolean(errors.description))}
                    {...aria('description', 'workshop-description-hint')}
                />
                <CharCount
                    id="workshop-description-hint"
                    length={description.length}
                    max={SERVICE_LIMITS.descriptionMax}
                    hint={`Mínimo ${SERVICE_LIMITS.descriptionMin} caracteres.`}
                />
                <FieldError id="workshop-description-error" message={errors.description} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-category">
                        Categoría
                    </label>
                    <select
                        id="workshop-category"
                        name="category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={fieldClass(Boolean(errors.category))}
                        {...aria('category')}
                    >
                        {categories.map((cat) => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>
                    <FieldError id="workshop-category-error" message={errors.category} />
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-durationHours">
                        Duración (lo que paga cada asistente)
                    </label>
                    <select
                        id="workshop-durationHours"
                        name="durationHours"
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className={fieldClass(Boolean(errors.durationHours))}
                        {...aria('durationHours')}
                    >
                        {DURATIONS.map((h) => (
                            <option key={h} value={h}>
                                {formatHours(h)}
                            </option>
                        ))}
                    </select>
                    <FieldError id="workshop-durationHours-error" message={errors.durationHours} />
                </div>
                <div>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-maxParticipants">
                        Plazas
                    </label>
                    <select
                        id="workshop-maxParticipants"
                        name="maxParticipants"
                        value={places}
                        onChange={(e) => setPlaces(Number(e.target.value))}
                        className={fieldClass(Boolean(errors.maxParticipants))}
                        {...aria('maxParticipants')}
                    >
                        {PLACES.map((n) => (
                            <option key={n} value={n}>
                                {n} plazas
                            </option>
                        ))}
                    </select>
                    <FieldError id="workshop-maxParticipants-error" message={errors.maxParticipants} />
                </div>
            </div>

            <ModalityField prefix="workshop" value={modality} onChange={setModality} error={errors.modality} />

            <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="workshop-scheduledAt">
                    Fecha y hora de inicio
                </label>
                <input
                    id="workshop-scheduledAt"
                    name="scheduledAt"
                    type="datetime-local"
                    required
                    min={minDate}
                    value={localDate}
                    onChange={(e) => setLocalDate(e.target.value)}
                    className={`${fieldClass(Boolean(errors.scheduledAt))} min-h-11 appearance-none`}
                    {...aria('scheduledAt', 'workshop-scheduledAt-hint')}
                />
                <p id="workshop-scheduledAt-hint" className="text-xs text-slate-500 mt-1">
                    Con al menos {L.minLeadMinutes} minutos de antelación. Las reservas se cierran al empezar.
                </p>
                <FieldError id="workshop-scheduledAt-error" message={errors.scheduledAt} />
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

            <div className="pt-2 flex items-center justify-end gap-3">
                <Link
                    href="/?tab=workshops"
                    className="tap px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                    Cancelar
                </Link>
                <SubmitButton
                    pending={isPending}
                    pendingLabel="Publicando…"
                    className="tap bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                >
                    Publicar taller
                </SubmitButton>
            </div>
        </form>
    );
}
