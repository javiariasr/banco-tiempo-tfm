/**
 * «Recordar mi correo en este dispositivo» (Hito 6.3). Solo se guarda el
 * correo, nunca la contraseña, y solo si la persona marca la casilla
 * (desmarcada por defecto). Está declarado en la Política de Cookies.
 */
export const REMEMBERED_EMAIL_KEY = 'chronoshare_last_email';

export function readRememberedEmail(): string | null {
    try {
        return window.localStorage.getItem(REMEMBERED_EMAIL_KEY);
    } catch {
        return null; // navegación privada o almacenamiento bloqueado
    }
}

export function saveRememberedEmail(email: string | null): void {
    try {
        if (email) window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
        else window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    } catch {
        // Sin almacenamiento disponible: simplemente no se recuerda
    }
}
