'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { looksLikeEmail } from '@/lib/password-reset';
import { getAppOrigin } from '@/lib/app-url';

/**
 * «¿Has olvidado tu contraseña?» (Hito 10). Supabase Auth envía el correo con
 * el enlace (plantilla «Reset password», que apunta a {{ .RedirectTo }} = /auth/confirm). Siempre
 * se responde lo mismo, para no revelar qué correos tienen cuenta.
 */
export async function requestPasswordReset(formData: FormData) {
    const email = String(formData.get('email') || '').trim();
    if (!looksLikeEmail(email)) {
        redirect(`/recuperar-contrasena?error=${encodeURIComponent('Escribe el correo con el que creaste la cuenta.')}`);
    }

    // Solo cuentas de ChronoShare que siguen activas: una cuenta borrada puede
    // seguir en Auth si faltaba la clave de servicio, y no debe recibir nada
    const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { isAnonymized: true },
    });

    if (user && !user.isAnonymized) {
        const supabase = await createClient();
        // La plantilla usa {{ .RedirectTo }}: así el enlace vuelve a la
        // instalación que lo pidió (localhost o producción) y no a la Site URL
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${await getAppOrigin()}/auth/confirm`,
        });
        // Límite de envíos o un fallo del correo: se anota, pero la respuesta es la misma
        if (error) console.error('[recuperar contraseña] Supabase no ha enviado el correo:', error.message);
    }

    redirect('/recuperar-contrasena?enviado=1');
}
