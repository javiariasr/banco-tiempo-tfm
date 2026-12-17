/**
 * Recuperación de la contraseña por correo (Hito 10). Textos y reglas comunes
 * a las páginas, las acciones y las pruebas.
 */
export const PASSWORD_MIN_LENGTH = 6;

/** Mismo mensaje exista o no la cuenta: así no se revela quién está registrado */
export const RESET_SENT_MESSAGE =
    'Si hay una cuenta con ese correo, te hemos enviado un enlace para elegir una contraseña nueva. Revisa también la carpeta de correo no deseado. El enlace caduca en una hora.';

export const RESET_LINK_INVALID = 'El enlace no es válido o ha caducado. Pide uno nuevo.';

/** Comprobación sencilla del formato; la definitiva la hace Supabase */
export function looksLikeEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Mensajes de Supabase Auth al cambiar la contraseña, en español */
export function passwordUpdateErrorMessage(code: string | undefined): string {
    if (code === 'same_password') return 'La contraseña nueva tiene que ser distinta de la anterior.';
    if (code === 'weak_password') return `Elige una contraseña más segura, de al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    return 'No se ha podido cambiar la contraseña. Pide un enlace nuevo e inténtalo otra vez.';
}
