'use client';

import { useActionState, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import CardHeader from '@/components/CardHeader';
import { CharCount, FieldError, ModalityField, describedBy as fieldDescribedBy, fieldClass as inputClass, useFocusFirstError, submitWithoutReset } from '@/components/FormField';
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

export default function ServiceForm({ action, initialValues, submitLabel, pendingLabel, cancelHref, withAssistant }: Props) {
    const [state, formAction, isPending] = useActionState(action, { errors: {} });
    const [values, setValues] = useState<ServiceFormValues>(initialValues);
    const formRef = useRef<HTMLFormElement>(null);
    const set = (field: keyof ServiceFormValues) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
    const errors = state.errors;

    // Tras un error del servidor, el foco va al primer campo que hay que corregir
    useFocusFirstError(formRef, errors, FIELD_ORDER);

    const describedBy = (field: ServiceField, hint?: string) =>
        fieldDescribedBy('service', field, Boolean(errors[field]), hint);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_17rem] gap-8 items-start">
            <div className="space-y-6 min-w-0">
                {withAssistant && <Assistant onFill={(data) => setValues((v) => ({ ...v, ...data }))} />}

                {state.message && <Alert variant="error">{state.message}</Alert>}

                <form ref={formRef} onSubmit={submitWithoutReset(formAction)} className="space-y-5" noValidate={false}>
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
                            aria-describedby={describedBy('title', 'service-title-count')}
                            className={inputClass(Boolean(errors.title))}
                        />
                        <CharCount id="service-title-count" length={values.title.length} max={SERVICE_LIMITS.titleMax} />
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
                        <CharCount
                            id="service-description-hint"
                            length={values.description.length}
                            max={SERVICE_LIMITS.descriptionMax}
                            hint={`Mínimo ${SERVICE_LIMITS.descriptionMin} caracteres.`}
                        />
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

                    <ModalityField
                        prefix="service"
                        value={values.modality}
                        onChange={(m) => set('modality')(m)}
                        error={errors.modality}
                    />

                    <div className="pt-2 flex items-center justify-end gap-3">
                        <Link
                            href={cancelHref}
                            className="tap px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                            Cancelar
                        </Link>
                        <SubmitButton
                            pending={isPending}
                            pendingLabel={pendingLabel}
                            className="tap bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                        >
                            {submitLabel}
                        </SubmitButton>
                    </div>
                </form>
            </div>

            {/* Vista previa en vivo de la tarjeta del catálogo, con la misma cabecera
                (Hito 5, N-02). Solo en escritorio, donde cabe al lado. */}
            <aside aria-label="Vista previa del anuncio" className="hidden lg:block sticky top-24 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">Así se verá en el catálogo</p>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                    <CardHeader
                        category={values.category}
                        modality={values.modality}
                        title={values.title.trim() || 'Título de tu servicio'}
                        description={values.description.trim() || 'Aquí aparecerá el principio de la descripción.'}
                        price={formatHours(Number(values.hoursCost) || 0)}
                        priceClass="bg-slate-900 text-white"
                    />
                </div>
                <p className="text-xs text-slate-600">
                    <span aria-hidden="true">💡 </span>La mayoría de servicios cuestan entre 1 y 2 h. Piensa en lo que
                    dura de verdad una sesión.
                </p>
            </aside>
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
        // Plegado: es un atajo, no el camino principal (Hito 5, N-01)
        <details className="group rounded-xl border border-indigo-200/80 bg-indigo-50/60">
            <summary className="tap flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-indigo-950 [&::-webkit-details-marker]:hidden">
                <span>
                    <span aria-hidden="true">✨ </span>¿Te ayudo a redactarlo?{' '}
                    <span className="font-normal text-indigo-800">Descríbelo en una frase</span>
                </span>
                <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="size-4 shrink-0 transition-transform group-open:rotate-180"
                >
                    <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                        clipRule="evenodd"
                    />
                </svg>
            </summary>
            <div className="space-y-3 px-4 pb-4">
                <p className="text-xs text-indigo-900">
                    La IA redactará el título y la descripción, y sugerirá la categoría y la duración. Después puedes
                    cambiar lo que quieras.
                </p>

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
        </details>
    );
}
