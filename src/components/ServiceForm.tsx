'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { formatHours } from '@/lib/format';
import {
    SERVICE_CATEGORIES,
    SERVICE_HOUR_OPTIONS,
    SERVICE_LIMITS,
    type ServiceField,
    type ServiceFormState,
    type ServiceFormValues,
} from '@/lib/service-form';
import { generateServiceWithAI } from '@/app/services/new/ai-actions';

/**
 * Formulario único de servicio para el alta y la edición (Hito 5, S-04 y S-05).
 *
 * - useActionState: si el servidor rechaza algo, la página no se recarga, lo
 *   escrito se conserva y cada campo muestra su error debajo (aria-invalid y
 *   aria-describedby). El foco va al primer campo con error.
 * - Los mismos campos, límites y textos en alta y edición.
 * - En el alta, el asistente de redacción con IA rellena los campos.
 *
 * Nielsen n.º 9 (Recuperarse de errores) y n.º 4 (Consistencia); WCAG 3.3.1 y 3.3.3.
 */
type Props = {
    action: (prev: ServiceFormState, formData: FormData) => Promise<ServiceFormState>;
    initialValues: ServiceFormValues;
    submitLabel: string;
    pendingLabel: string;
    cancelHref: string;
    withAssistant?: boolean;
};

const FIELD_ORDER: ServiceField[] = ['title', 'description', 'category', 'hoursCost', 'modality'];
const inputClass = (invalid: boolean) =>
    `mt-1 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 ${
        invalid ? 'border-red-400' : 'border-slate-300'
    }`;

function FieldError({ id, message }: { id: string; message?: string }) {
    if (!message) return null;
    return (
        <p id={id} className="mt-1 text-sm text-red-700">
            {message}
        </p>
    );
}

export default function ServiceForm({ action, initialValues, submitLabel, pendingLabel, cancelHref, withAssistant }: Props) {
    const [state, formAction] = useActionState(action, { errors: {} });
    const [values, setValues] = useState<ServiceFormValues>(initialValues);
    const formRef = useRef<HTMLFormElement>(null);
    const set = (field: keyof ServiceFormValues) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
    const errors = state.errors;

    // Tras un error del servidor, el foco va al primer campo que hay que corregir
    useEffect(() => {
        const first = FIELD_ORDER.find((f) => errors[f]);
        if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }, [errors]);

    const describedBy = (field: ServiceField, hint?: string) =>
        [hint, errors[field] ? `service-${field}-error` : null].filter(Boolean).join(' ') || undefined;

    return (
        <div className="space-y-6">
            {withAssistant && <Assistant onFill={(data) => setValues((v) => ({ ...v, ...data }))} />}

            {state.message && <Alert variant="error">{state.message}</Alert>}

            <form ref={formRef} action={formAction} className="space-y-5" noValidate={false}>
                <div>
                    <label htmlFor="service-title" className="block text-sm font-medium text-slate-700">
                        Título del servicio
                    </label>
                    <input
                        id="service-title"
                        name="title"
                        type="text"
                        required
                        minLength={SERVICE_LIMITS.titleMin}
                        maxLength={SERVICE_LIMITS.titleMax}
                        value={values.title}
                        onChange={(e) => set('title')(e.target.value)}
                        placeholder="Ej. Clases particulares de SQL y bases de datos"
                        aria-invalid={Boolean(errors.title)}
                        aria-describedby={describedBy('title')}
                        className={inputClass(Boolean(errors.title))}
                    />
                    <FieldError id="service-title-error" message={errors.title} />
                </div>

                <div>
                    <label htmlFor="service-description" className="block text-sm font-medium text-slate-700">
                        Descripción detallada
                    </label>
                    <textarea
                        id="service-description"
                        name="description"
                        required
                        rows={5}
                        minLength={SERVICE_LIMITS.descriptionMin}
                        maxLength={SERVICE_LIMITS.descriptionMax}
                        value={values.description}
                        onChange={(e) => set('description')(e.target.value)}
                        placeholder="Explica qué incluye tu servicio, nivel recomendado, herramientas que usáis..."
                        aria-invalid={Boolean(errors.description)}
                        aria-describedby={describedBy('description', 'service-description-hint')}
                        className={inputClass(Boolean(errors.description))}
                    />
                    <p id="service-description-hint" className="mt-1 text-xs text-slate-500">
                        Entre {SERVICE_LIMITS.descriptionMin} y {SERVICE_LIMITS.descriptionMax} caracteres.
                    </p>
                    <FieldError id="service-description-error" message={errors.description} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="service-category" className="block text-sm font-medium text-slate-700">
                            Categoría
                        </label>
                        <select
                            id="service-category"
                            name="category"
                            value={values.category}
                            onChange={(e) => set('category')(e.target.value)}
                            aria-invalid={Boolean(errors.category)}
                            aria-describedby={describedBy('category')}
                            className={inputClass(Boolean(errors.category))}
                        >
                            {SERVICE_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat}
                                </option>
                            ))}
                        </select>
                        <FieldError id="service-category-error" message={errors.category} />
                    </div>

                    <div>
                        <label htmlFor="service-hoursCost" className="block text-sm font-medium text-slate-700">
                            Duración (y coste en horas)
                        </label>
                        <select
                            id="service-hoursCost"
                            name="hoursCost"
                            value={values.hoursCost}
                            onChange={(e) => set('hoursCost')(e.target.value)}
                            aria-invalid={Boolean(errors.hoursCost)}
                            aria-describedby={describedBy('hoursCost')}
                            className={inputClass(Boolean(errors.hoursCost))}
                        >
                            {SERVICE_HOUR_OPTIONS.map((h) => (
                                <option key={h} value={String(h)}>
                                    {formatHours(h)}
                                    {h === 0.5 ? ' (30 min)' : ''}
                                </option>
                            ))}
                        </select>
                        <FieldError id="service-hoursCost-error" message={errors.hoursCost} />
                    </div>
                </div>

                <fieldset aria-describedby={describedBy('modality')}>
                    <legend className="block text-sm font-medium text-slate-700 mb-2">Modalidad</legend>
                    <div className="grid grid-cols-2 gap-3">
                        {[
                            { value: 'ONLINE' as const, label: '💻 Online' },
                            { value: 'IN_PERSON' as const, label: '📍 Presencial' },
                        ].map((opt) => (
                            <label
                                key={opt.value}
                                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-slate-50 ${
                                    values.modality === opt.value ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="modality"
                                    value={opt.value}
                                    checked={values.modality === opt.value}
                                    onChange={() => set('modality')(opt.value)}
                                    className="text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="whitespace-nowrap text-sm font-medium text-slate-800">{opt.label}</span>
                            </label>
                        ))}
                    </div>
                    <FieldError id="service-modality-error" message={errors.modality} />
                </fieldset>

                <div className="pt-2 flex items-center justify-end gap-3">
                    <Link
                        href={cancelHref}
                        className="tap px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                        Cancelar
                    </Link>
                    <SubmitButton
                        pendingLabel={pendingLabel}
                        className="tap bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                    >
                        {submitLabel}
                    </SubmitButton>
                </div>
            </form>
        </div>
    );
}

/** Asistente de redacción con IA (solo en el alta): rellena los campos del formulario */
function Assistant({ onFill }: { onFill: (data: Partial<ServiceFormValues>) => void }) {
    const [idea, setIdea] = useState('');
    const [aiError, setAiError] = useState<string | null>(null);
    const [isGenerating, startTransition] = useTransition();

    const handleGenerate = () => {
        setAiError(null);
        startTransition(async () => {
            const result = await generateServiceWithAI(idea);
            if (result.error) {
                setAiError(result.error);
                return;
            }
            if (result.data) {
                onFill({
                    title: result.data.title,
                    description: result.data.description,
                    category: result.data.category,
                    // «1.0» → «1»: el mismo valor que usan las opciones del desplegable
                    hoursCost: String(Number(result.data.hoursCost)),
                });
            }
        });
    };

    return (
        <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-r from-indigo-50 to-violet-50 border border-indigo-200/80 space-y-3">
            <div>
                <p className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                    <span>✨ Asistente de Redacción con Gemini</span>
                </p>
                <p className="text-xs text-indigo-800 mt-0.5">
                    Describe en una frase qué sabes hacer y la IA redactará el título, la descripción y sugerirá categoría y duración.
                </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="service-ai-idea" className="sr-only">
                    Describe en una frase qué sabes hacer
                </label>
                <input
                    id="service-ai-idea"
                    type="text"
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder="Ej. Puedo ayudar a preparar el examen de cálculo o arreglar bicis..."
                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={isGenerating || !idea.trim()}
                    className="tap bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
                >
                    {isGenerating ? '✨ Redactando...' : '✨ Autocompletar'}
                </button>
            </div>

            {aiError && (
                <p role="alert" className="text-xs text-red-700 font-medium">
                    {aiError}
                </p>
            )}
            {isGenerating && (
                <p role="status" className="sr-only">
                    Redactando el anuncio con la IA…
                </p>
            )}
        </div>
    );
}
