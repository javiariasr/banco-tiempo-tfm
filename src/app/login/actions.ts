'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { hasAcceptedPrivacy, PRIVACY_REQUIRED_MESSAGE } from '@/lib/privacy';
import { isAnonymizedAccount } from '@/lib/account-status';
import { TEXT_LIMITS } from '@/lib/text-limits';

export async function login(formData: FormData) {
    const supabase = await createClient();

    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '');

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if (error) {
        const next = safeNextPath(formData.get('next'));
        redirect(
            `/login?error=${encodeURIComponent('Credenciales incorrectas o usuario no encontrado.')}${next !== '/' ? `&next=${encodeURIComponent(next)}` : ''}`
        );
    }

    // Cuenta borrada a petición de su titular (Hito 6.4): aunque Auth la
    // conservara (p. ej. sin clave de servicio), no se puede volver a entrar.
    if (await isAnonymizedAccount(data.user?.id)) {
        await supabase.auth.signOut();
        redirect(`/login?error=${encodeURIComponent('Credenciales incorrectas o usuario no encontrado.')}`);
    }

    revalidatePath('/', 'layout');
    redirect(safeNextPath(formData.get('next')));
}

/**
 * Solo rutas internas: «/algo», nunca «//dominio» ni «/\dominio» ni una URL
 * completa (evita usar el acceso para redirigir a otra web).
 */
function safeNextPath(value: FormDataEntryValue | null): string {
    const next = typeof value === 'string' ? value : '';
    return /^\/(?![\/\\])/.test(next) ? next : '/';
}

export async function signup(formData: FormData) {
    const supabase = await createClient();

    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '');
    const name = String(formData.get('name') || '').trim();
    const universityIdRaw = String(formData.get('universityId') || '').trim();
    const campusCenterIdRaw = String(formData.get('campusCenterId') || '').trim();
    const customArea = String(formData.get('universityOrArea') || '').trim();

    if (!name || !email || password.length < 6) {
        redirect(
            `/login?mode=signup&error=${encodeURIComponent(
                'Completa nombre, correo y una contraseña de al menos 6 caracteres.'
            )}`
        );
    }

    if (name.length > TEXT_LIMITS.name || customArea.length > TEXT_LIMITS.area) {
        redirect(
            `/login?mode=signup&error=${encodeURIComponent(
                `El nombre puede tener como mucho ${TEXT_LIMITS.name} caracteres y la universidad o zona, ${TEXT_LIMITS.area}.`
            )}`
        );
    }

    // Consentimiento explícito (Hito 6.4): se comprueba antes de crear nada en Auth
    if (!hasAcceptedPrivacy(formData)) {
        redirect(`/login?mode=signup&error=${encodeURIComponent(PRIVACY_REQUIRED_MESSAGE)}`);
    }

    let validUniversityId: string | null = null;
    let validCampusCenterId: string | null = null;
    let resolvedLabel: string | null = customArea || null;

    // Validar integridad entre Universidad y Centro/Campus en servidor
    if (universityIdRaw) {
        const university = await prisma.university.findUnique({
            where: { id: universityIdRaw },
            select: { id: true, name: true, acronym: true },
        });

        if (university) {
            validUniversityId = university.id;
            resolvedLabel = university.acronym
                ? `${university.acronym} - ${university.name}`
                : university.name;

            if (campusCenterIdRaw) {
                const center = await prisma.campusCenter.findFirst({
                    where: {
                        id: campusCenterIdRaw,
                        universityId: university.id,
                    },
                    select: { id: true, name: true },
                });

                if (center) {
                    validCampusCenterId = center.id;
                    resolvedLabel = `${university.acronym || university.name} · ${center.name}`;
                }
            }
        }
    }

    const { data, error } = await supabase.auth.signUp({
        email,
        password,
    });

    if (error || !data.user) {
        redirect(
            `/login?mode=signup&error=${encodeURIComponent(
                error?.message || 'No se pudo completar el registro.'
            )}`
        );
    }

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.user.create({
            data: {
                id: data.user!.id,
                email,
                name,
                universityId: validUniversityId,
                campusCenterId: validCampusCenterId,
                universityOrArea: resolvedLabel,
                availableHours: 5.0,
                privacyAcceptedAt: new Date(),
            },
        });

        await tx.transaction.create({
            data: {
                userId: data.user!.id,
                amount: 5.0,
                type: 'WELCOME_BONUS',
                description: 'Bono de bienvenida por registro en ChronoShare',
            },
        });
    });

    revalidatePath('/', 'layout');
    redirect('/');
}

export async function signout() {
    const supabase = await createClient();
    await supabase.auth.signOut();
    revalidatePath('/', 'layout');
    redirect('/login');
}