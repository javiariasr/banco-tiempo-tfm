import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { RESET_LINK_INVALID } from '@/lib/password-reset';

/**
 * Enlace del correo de recuperación (Hito 10). La plantilla de Supabase envía
 * aquí `token_hash` y `type=recovery`. Se usa verifyOtp en lugar del
 * intercambio de código, para que el enlace funcione aunque se abra en otro
 * navegador o en el móvil. Si es válido, abre una sesión y lleva a elegir la
 * contraseña nueva.
 */
export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const tokenHash = searchParams.get('token_hash');
    const type = searchParams.get('type');
    const invalid = NextResponse.redirect(
        `${origin}/recuperar-contrasena?error=${encodeURIComponent(RESET_LINK_INVALID)}`
    );

    if (!tokenHash || type !== 'recovery') return invalid;

    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
    if (error) return invalid;

    const {
        data: { user },
    } = await supabase.auth.getUser();
    const account = user
        ? await prisma.user.findUnique({ where: { id: user.id }, select: { isAnonymized: true } })
        : null;

    // Sin cuenta de ChronoShare o borrada: no se deja la sesión abierta
    if (!account || account.isAnonymized) {
        await supabase.auth.signOut();
        return invalid;
    }

    return NextResponse.redirect(`${origin}/nueva-contrasena`);
}
