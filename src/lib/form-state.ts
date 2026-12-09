/**
 * Estado que devuelve una acción de formulario a useActionState cuando algo no
 * es válido (Hito 5, S-04 y bloque 5.7): un error por campo y uno general.
 */
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export type FormState<F extends string> = {
    errors: FieldErrors<F>;
    /** Error general, no ligado a un campo */
    message?: string;
};
