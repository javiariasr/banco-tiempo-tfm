import type { ServiceModality } from '@prisma/client';
import { formatHours } from '@/lib/format';

/**
 * Reglas y validación del formulario de servicio, comunes al alta y a la
 * edición (Hito 5, S-04 y S-05). Sin acceso a la base de datos, para poder
 * usarlas también en el cliente.
 */
export const SERVICE_CATEGORIES = ['Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'] as const;

/** Valores de ServiceModality (sin importar @prisma/client en el cliente) */
export const SERVICE_MODALITIES = ['ONLINE', 'IN_PERSON'] as const satisfies readonly ServiceModality[];

export const SERVICE_LIMITS = {
    titleMin: 5,
    titleMax: 100,
    descriptionMin: 15,
    descriptionMax: 1500,
    hoursMin: 0.5,
    hoursMax: 10,
} as const;

/** Duraciones ofrecidas: de media en media hora entre el mínimo y el máximo */
export const SERVICE_HOUR_OPTIONS = Array.from(
    { length: (SERVICE_LIMITS.hoursMax - SERVICE_LIMITS.hoursMin) / 0.5 + 1 },
    (_, i) => SERVICE_LIMITS.hoursMin + i * 0.5
);

export type ServiceField = 'title' | 'description' | 'category' | 'hoursCost' | 'modality';

export type ServiceFormValues = {
    title: string;
    description: string;
    category: string;
    hoursCost: string;
    modality: ServiceModality;
};

/** Estado que devuelve la acción a useActionState cuando algo no es válido */
export type ServiceFormState = {
    errors: Partial<Record<ServiceField, string>>;
    /** Error general (no ligado a un campo) */
    message?: string;
};

export type ServiceData = {
    title: string;
    description: string;
    category: string;
    hoursCost: number;
    modality: ServiceModality;
};

export function parseServiceForm(formData: FormData): { data?: ServiceData; errors: ServiceFormState['errors'] } {
    const title = String(formData.get('title') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();
    const modality = String(formData.get('modality') ?? '');
    const hoursCost = Number(formData.get('hoursCost'));
    const { titleMin, titleMax, descriptionMin, descriptionMax, hoursMin, hoursMax } = SERVICE_LIMITS;

    const errors: ServiceFormState['errors'] = {};
    if (title.length < titleMin || title.length > titleMax) {
        errors.title = `El título debe tener entre ${titleMin} y ${titleMax} caracteres (ahora tiene ${title.length}).`;
    }
    if (description.length < descriptionMin || description.length > descriptionMax) {
        errors.description = `La descripción debe tener entre ${descriptionMin} y ${descriptionMax} caracteres (ahora tiene ${description.length}).`;
    }
    if (!(SERVICE_CATEGORIES as readonly string[]).includes(category)) {
        errors.category = 'Elige una de las categorías de la lista.';
    }
    if (Number.isNaN(hoursCost) || hoursCost < hoursMin || hoursCost > hoursMax) {
        errors.hoursCost = `La duración debe estar entre ${formatHours(hoursMin)} y ${formatHours(hoursMax)}.`;
    }
    if (!(SERVICE_MODALITIES as readonly string[]).includes(modality)) {
        errors.modality = 'Indica si el servicio es online o presencial.';
    }

    if (Object.keys(errors).length > 0) return { errors };
    return {
        errors,
        data: {
            title,
            description,
            category,
            // Siempre en medias horas
            hoursCost: Math.round(hoursCost * 2) / 2,
            modality: modality as ServiceModality,
        },
    };
}
