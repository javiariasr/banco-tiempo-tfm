import type { ServiceModality } from '@prisma/client';
import { formatHours } from '@/lib/format';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import { SERVICE_LIMITS, SERVICE_MODALITIES } from '@/lib/service-form';
import type { FormState } from '@/lib/form-state';

/**
 * Validación del formulario «Busco ayuda» (Hito 5, bloque 5.7). Sin acceso a la
 * base de datos: la acción la usa en el servidor y devuelve un error por campo.
 * Mismos límites de texto y horas que los servicios.
 */
export type HelpRequestField = 'title' | 'description' | 'category' | 'hoursOffered' | 'modality';
export type HelpRequestFormState = FormState<HelpRequestField>;

export type HelpRequestData = {
    title: string;
    description: string;
    category: string;
    hoursOffered: number;
    modality: ServiceModality;
};

export function parseHelpRequestForm(formData: FormData): {
    data?: HelpRequestData;
    errors: HelpRequestFormState['errors'];
} {
    const title = String(formData.get('title') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();
    const modality = String(formData.get('modality') ?? '');
    const hours = Number(formData.get('hoursOffered'));
    const { titleMin, titleMax, descriptionMin, descriptionMax, hoursMin, hoursMax } = SERVICE_LIMITS;

    const errors: HelpRequestFormState['errors'] = {};
    if (title.length < titleMin || title.length > titleMax) {
        errors.title = `El título debe tener entre ${titleMin} y ${titleMax} caracteres (ahora tiene ${title.length}).`;
    }
    if (description.length < descriptionMin || description.length > descriptionMax) {
        errors.description = `La descripción debe tener entre ${descriptionMin} y ${descriptionMax} caracteres (ahora tiene ${description.length}).`;
    }
    if (!HELP_REQUEST_CATEGORIES.includes(category)) {
        errors.category = 'Elige una de las categorías de la lista.';
    }
    if (Number.isNaN(hours) || hours < hoursMin || hours > hoursMax) {
        errors.hoursOffered = `Las horas ofrecidas deben estar entre ${formatHours(hoursMin)} y ${formatHours(hoursMax)}.`;
    }
    if (!(SERVICE_MODALITIES as readonly string[]).includes(modality)) {
        errors.modality = 'Indica si la ayuda es online o presencial.';
    }

    if (Object.keys(errors).length > 0) return { errors };
    return {
        errors,
        data: {
            title,
            description,
            category,
            hoursOffered: Math.round(hours * 2) / 2,
            modality: modality as ServiceModality,
        },
    };
}
