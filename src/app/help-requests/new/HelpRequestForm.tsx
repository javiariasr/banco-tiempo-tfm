'use client';

import { useActionState, useRef, useState } from 'react';
import Link from 'next/link';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { CharCount, FieldError, ModalityField, describedBy, fieldClass, useFocusFirstError, submitWithoutReset } from '@/components/FormField';
import { formatHours } from '@/lib/format';
import { HELP_REQUEST_CATEGORIES, HELP_REQUEST_HOURS_OPTIONS } from '@/lib/help-requests';
import type { HelpRequestField, HelpRequestFormState } from '@/lib/help-request-form';
import { SERVICE_LIMITS } from '@/lib/service-form';
import { createHelpRequest } from '../actions';

/**
 * Formulario «Busco ayuda» (Hito 5, bloque 5.7). Igual que el de servicios:
 * todos los campos controlados, así que si el servidor rechaza algo lo escrito
 * se conserva, cada campo muestra su error y el foco va al primero.
 */
const FIELD_ORDER: readonly HelpRequestField[] = ['title', 'description', 'category', 'hoursOffered', 'modality'];

export default function HelpRequestForm({ availableHours }: { availableHours: number }) {
    const [state, formAction, isPending] = useActionState<HelpRequestFormState, FormData>(createHelpRequest, { errors: {} });
    const [values, setValues] = useState({
        title: '',
        description: '',
        category: 'Académico',
        // Por defecto 1 h, o lo máximo que permita el saldo si es menos
        hoursOffered: String(Math.min(1, Math.floor(availableHours * 2) / 2)),
        modality: 'ONLINE',
    });
    const formRef = useRef<HTMLFormElement>(null);
    const set = (field: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
    const errors = state.errors;
    useFocusFirstError(formRef, errors, FIELD_ORDER);

    const aria = (field: HelpRequestField, hint?: string) => ({
        'aria-invalid': Boolean(errors[field]),
        'aria-describedby': describedBy('help', field, Boolean(errors[field]), hint),
    });

    return (
        <div className="space-y-5">
            {state.message && <Alert variant="error">{state.message}</Alert>}

            <form ref={formRef} onSubmit={submitWithoutReset(formAction)} className="space-y-5">
                <div>
                    <label htmlFor="help-title" className="block text-sm font-medium text-slate-700">
                        ¿Qué necesitas?
                    </label>
                    <input
                        id="help-title"
                        name="title"
                        type="text"
                        required
                        minLength={SERVICE_LIMITS.titleMin}
                        maxLength={SERVICE_LIMITS.titleMax}
                        value={values.title}
                        onChange={(e) => set('title')(e.target.value)}
                        placeholder="Ej. Busco ayuda para preparar el examen de Estadística"
                        className={fieldClass(Boolean(errors.title))}
                        {...aria('title', 'help-title-count')}
                    />
                    <CharCount id="help-title-count" length={values.title.length} max={SERVICE_LIMITS.titleMax} />
                    <FieldError id="help-title-error" message={errors.title} />
                </div>

                <div>
                    <label htmlFor="help-description" className="block text-sm font-medium text-slate-700">
                        Descripción
                    </label>
                    <textarea
                        id="help-description"
                        name="description"
                        required
                        minLength={SERVICE_LIMITS.descriptionMin}
                        maxLength={SERVICE_LIMITS.descriptionMax}
                        rows={5}
                        value={values.description}
                        onChange={(e) => set('description')(e.target.value)}
                        placeholder="Explica el contexto, el nivel, fechas aproximadas..."
                        className={fieldClass(Boolean(errors.description))}
                        {...aria('description', 'help-description-hint')}
                    />
                    <CharCount
                        id="help-description-hint"
                        length={values.description.length}
                        max={SERVICE_LIMITS.descriptionMax}
                        hint={`Mínimo ${SERVICE_LIMITS.descriptionMin} caracteres.`}
                    />
                    <FieldError id="help-description-error" message={errors.description} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="help-category" className="block text-sm font-medium text-slate-700">
                            Categoría
                        </label>
                        <select
                            id="help-category"
                            name="category"
                            value={values.category}
                            onChange={(e) => set('category')(e.target.value)}
                            className={fieldClass(Boolean(errors.category))}
                            {...aria('category')}
                        >
                            {HELP_REQUEST_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat}
                                </option>
                            ))}
                        </select>
                        <FieldError id="help-category-error" message={errors.category} />
                    </div>

                    <div>
                        <label htmlFor="help-hoursOffered" className="block text-sm font-medium text-slate-700">
                            Horas que ofreces
                        </label>
                        <select
                            id="help-hoursOffered"
                            name="hoursOffered"
                            value={values.hoursOffered}
                            onChange={(e) => set('hoursOffered')(e.target.value)}
                            className={fieldClass(Boolean(errors.hoursOffered))}
                            {...aria('hoursOffered')}
                        >
                            {HELP_REQUEST_HOURS_OPTIONS.map((h) => (
                                <option key={h} value={String(h)} disabled={h > availableHours}>
                                    {formatHours(h)}
                                    {h > availableHours ? ' (sin saldo)' : ''}
                                </option>
                            ))}
                        </select>
                        <FieldError id="help-hoursOffered-error" message={errors.hoursOffered} />
                    </div>
                </div>

                <ModalityField
                    prefix="help"
                    value={values.modality}
                    onChange={(m) => set('modality')(m)}
                    error={errors.modality}
                />

                <div className="pt-2 flex items-center justify-end gap-3">
                    <Link
                        href="/?tab=requests"
                        className="tap px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                        Cancelar
                    </Link>
                    <SubmitButton
                        pending={isPending}
                        pendingLabel="Publicando…"
                        className="tap bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                    >
                        Publicar petición
                    </SubmitButton>
                </div>
            </form>
        </div>
    );
}
