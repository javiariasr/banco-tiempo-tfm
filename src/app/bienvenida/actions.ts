'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { TransactionType } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { prisma } from '@/lib/prisma';
import { hasAcceptedPrivacy, PRIVACY_REQUIRED_MESSAGE } from '@/lib/privacy';
import { TEXT_LIMITS } from '@/lib/text-limits';

/**
 * Primer acceso con Google (Hito 6.4). La sesión de Auth ya existe, pero la
 * cuenta de ChronoShare (perfil, bono y libro mayor) solo se crea al aceptar
 * la Política de Privacidad y las Condiciones de Uso.
 */
export async function acceptWelcome(formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser || !authUser.email) redirect('/login');

    if (!hasAcceptedPrivacy(formData)) {
        redirect(`/bienvenida?error=${encodeURIComponent(PRIVACY_REQUIRED_MESSAGE)}`);
    }

    const existing = await prisma.user.findUnique({ where: { id: authUser.id }, select: { id: true } });
    if (existing) redirect('/');

    // El nombre viene de Google: se recorta al mismo máximo que en el alta con correo
    const fullName = String(
        authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email.split('@')[0]
    )
        .trim()
        .slice(0, TEXT_LIMITS.name);

    await prisma.$transaction(async (tx) => {
        await tx.user.create({
            data: {
                id: authUser.id,
                email: authUser.email!,
                name: fullName,
                availableHours: 5.0,
                heldHours: 0.0,
                privacyAcceptedAt: new Date(),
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

    revalidatePath('/', 'layout');
    redirect('/profile?welcome=1');
}

/**
 * No acepta: no se crea la cuenta y se borra también el usuario que Google
 * dejó en Auth, para no conservar ningún dato suyo.
 */
export async function declineWelcome() {
    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (authUser) {
        const existing = await prisma.user.findUnique({ where: { id: authUser.id }, select: { id: true } });
        // Solo si de verdad no tiene cuenta: nunca borrar una cuenta ya creada desde aquí
        if (!existing) {
            await supabase.auth.signOut();
            const admin = createAdminClient();
            if (admin) {
                const { error } = await admin.auth.admin.deleteUser(authUser.id);
                if (error) console.error('[bienvenida] No se pudo borrar el usuario de Auth:', error.message);
            } else {
                console.warn('[bienvenida] Falta SUPABASE_SECRET_KEY: el usuario de Auth no se ha borrado.');
            }
        }
    }

    revalidatePath('/', 'layout');
    redirect('/login?notice=registro-cancelado');
}
