import type { ServiceModality } from '@prisma/client';
import type { FormState } from '@/lib/form-state';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import { SERVICE_LIMITS, SERVICE_MODALITIES } from '@/lib/service-form';
import { WORKSHOP_LIMITS } from '@/lib/workshop-rules';

/**
 * Validación del formulario de taller (Hito 5, bloque 5.7). Sin acceso a la
 * base de datos: la acción la usa en el servidor y devuelve un error por campo.
 */
export type WorkshopField =
    | 'title'
    | 'description'
    | 'category'
    | 'modality'
    | 'durationHours'
    | 'maxParticipants'
    | 'scheduledAt';
export type WorkshopFormState = FormState<WorkshopField>;

export type WorkshopData = {
    title: string;
    description: string;
    category: string;
    modality: ServiceModality;
    durationHours: number;
    maxParticipants: number;
    scheduledAt: Date;
};

export function parseWorkshopForm(
    formData: FormData,
    now = Date.now()
): { data?: WorkshopData; errors: WorkshopFormState['errors'] } {
    const L = WORKSHOP_LIMITS;
    const { titleMin, titleMax, descriptionMin, descriptionMax } = SERVICE_LIMITS;
    const title = String(formData.get('title') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();
    const modality = String(formData.get('modality') ?? '');
    const duration = Number(formData.get('durationHours'));
    const maxParticipants = Number(formData.get('maxParticipants'));
    // La fecha llega en ISO (UTC), calculada en el navegador con su zona horaria
    const scheduledAt = new Date(String(formData.get('scheduledAtIso') ?? ''));

    const errors: WorkshopFormState['errors'] = {};
    if (title.length < titleMin || title.length > titleMax) {
        errors.title = `El título debe tener entre ${titleMin} y ${titleMax} caracteres (ahora tiene ${title.length}).`;
    }
    if (description.length < descriptionMin || description.length > descriptionMax) {
        errors.description = `La descripción debe tener entre ${descriptionMin} y ${descriptionMax} caracteres (ahora tiene ${description.length}).`;
    }
    if (!HELP_REQUEST_CATEGORIES.includes(category)) {
        errors.category = 'Elige una de las categorías de la lista.';
    }
    if (!(SERVICE_MODALITIES as readonly string[]).includes(modality)) {
        errors.modality = 'Indica si el taller es online o presencial.';
    }
    if (Number.isNaN(duration) || duration < L.minDuration || duration > L.maxDuration || (duration * 2) % 1 !== 0) {
        errors.durationHours = `La duración debe estar entre ${L.minDuration} y ${L.maxDuration} horas, en tramos de media hora.`;
    }
    if (!Number.isInteger(maxParticipants) || maxParticipants < L.minParticipants || maxParticipants > L.maxParticipants) {
        errors.maxParticipants = `Las plazas deben estar entre ${L.minParticipants} y ${L.maxParticipants}.`;
    }
    if (Number.isNaN(scheduledAt.getTime())) {
        errors.scheduledAt = 'Indica la fecha y la hora de inicio.';
    } else if (scheduledAt.getTime() < now + L.minLeadMinutes * 60_000) {
        errors.scheduledAt = `Elige una fecha futura, con al menos ${L.minLeadMinutes} minutos de antelación.`;
    }

    if (Object.keys(errors).length > 0) return { errors };
    return {
        errors,
        data: {
            title,
            description,
            category,
            modality: modality as ServiceModality,
            durationHours: duration,
            maxParticipants,
            scheduledAt,
        },
    };
}
