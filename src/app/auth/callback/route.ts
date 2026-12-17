import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');

    if (!code) {
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent('No se recibió autorización de Google.')}`
        );
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent('Error al iniciar sesión con Google.')}`
        );
    }

    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser || !authUser.email) {
        return NextResponse.redirect(`${origin}/login`);
    }

    const existingUser = await prisma.user.findUnique({
        where: { id: authUser.id },
        select: { id: true, isAnonymized: true },
    });

    // Primer acceso con Google (Hito 6.4): la cuenta no se crea hasta aceptar la
    // Política de Privacidad en /bienvenida. Hasta entonces no guardamos nada.
    if (!existingUser) {
        return NextResponse.redirect(`${origin}/bienvenida`);
    }

    // Cuenta borrada por su titular: no se puede volver a entrar
    if (existingUser.isAnonymized) {
        await supabase.auth.signOut();
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent('Esta cuenta se ha borrado y ya no se puede usar.')}`
        );
    }

    return NextResponse.redirect(`${origin}/`);
}
