'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { PASSWORD_MIN_LENGTH, passwordUpdateErrorMessage } from '@/lib/password-reset';

const withError = (message: string) => `/nueva-contrasena?error=${encodeURIComponent(message)}`;

/**
 * Guarda la contraseña nueva (Hito 10). Solo con la sesión que abre el enlace
 * del correo. Después se cierran todas las sesiones, también las de otros
 * dispositivos, y se pide entrar con la contraseña nueva.
 */
export async function updatePassword(formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const password = String(formData.get('password') || '');
    const confirmation = String(formData.get('confirmation') || '');

    if (password.length < PASSWORD_MIN_LENGTH) {
        redirect(withError(`La contraseña tiene que tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`));
    }
    if (password !== confirmation) {
        redirect(withError('Las dos contraseñas no coinciden.'));
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
        redirect(withError(passwordUpdateErrorMessage(error.code)));
    }

    await supabase.auth.signOut({ scope: 'global' });
    redirect('/login?notice=contrasena-cambiada');
}
