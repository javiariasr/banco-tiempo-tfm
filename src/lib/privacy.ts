/**
 * Consentimiento de privacidad (Hito 6.4). Nombre del campo compartido por la
 * casilla (PrivacyConsent) y las acciones que la comprueban en el servidor.
 */
export const PRIVACY_FIELD = 'acceptPrivacy';

/** La casilla solo llega en el formulario si está marcada. */
export function hasAcceptedPrivacy(formData: FormData): boolean {
    return formData.get(PRIVACY_FIELD) === 'on';
}

/** Texto del error cuando falta (mismo en registro y bienvenida). */
export const PRIVACY_REQUIRED_MESSAGE =
    'Para crear la cuenta tienes que aceptar la Política de Privacidad y las Condiciones de Uso.';


/** Palabra que hay que escribir para confirmar el borrado de la cuenta. */
export const DELETION_CONFIRM_WORD = 'BORRAR';
