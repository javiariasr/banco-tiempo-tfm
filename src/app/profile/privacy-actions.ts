'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { AccountDeletionBlockedError, anonymizeAccount } from '@/lib/account-deletion';
import { DELETION_CONFIRM_WORD } from '@/lib/privacy';

export type DeleteAccountState = { error?: string };

/**
 * «Borrar mi cuenta» (Hito 6.4). Orden:
 * 1. Anonimizar en la base de datos (una transacción; el libro mayor no cambia).
 * 2. Cerrar la sesión.
 * 3. Borrar el usuario de Supabase Auth, para que no pueda volver a entrar y
 *    no quede su correo. Si faltara la clave de servicio, el acceso sigue
 *    bloqueado igualmente porque la cuenta está marcada como anonimizada.
 */
export async function deleteMyAccount(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const confirmation = String(formData.get('confirmation') || '').trim().toUpperCase();
    if (confirmation !== DELETION_CONFIRM_WORD) {
        return { error: `Para confirmar, escribe ${DELETION_CONFIRM_WORD} en el campo.` };
    }

    try {
        await anonymizeAccount(user.id);
    } catch (e) {
        if (e instanceof AccountDeletionBlockedError) {
            return { error: 'Tienes actividad en curso. Ciérrala antes de borrar la cuenta.' };
        }
        console.error('[borrar cuenta] Error al anonimizar:', e);
        return { error: 'No se ha podido borrar la cuenta. Inténtalo de nuevo más tarde.' };
    }

    await supabase.auth.signOut();

    const admin = createAdminClient();
    if (admin) {
        const { error } = await admin.auth.admin.deleteUser(user.id);
        if (error) console.error('[borrar cuenta] No se pudo borrar el usuario de Auth:', error.message);
    } else {
        console.warn('[borrar cuenta] Falta SUPABASE_SERVICE_ROLE_KEY: el usuario de Auth no se ha borrado (el acceso queda bloqueado).');
    }

    revalidatePath('/', 'layout');
    redirect('/login?notice=cuenta-borrada');
}
