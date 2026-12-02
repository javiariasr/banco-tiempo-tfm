import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { TransactionType } from '@prisma/client';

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
        select: { id: true },
    });

    if (!existingUser) {
        const fullName =
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            authUser.email.split('@')[0];

        await prisma.$transaction(async (tx) => {
            await tx.user.create({
                data: {
                    id: authUser.id,
                    email: authUser.email!,
                    name: fullName,
                    availableHours: 5.0,
                    heldHours: 0.0,
                },
            });

            await tx.transaction.create({
                data: {
                    userId: authUser.id,
                    amount: 5.0,
                    type: TransactionType.WELCOME_BONUS,
                    description: 'Bono de bienvenida al registrarse con Google (+5.0h)',
                },
            });
        });

        return NextResponse.redirect(`${origin}/profile?welcome=1`);
    }

    return NextResponse.redirect(`${origin}/`);
}