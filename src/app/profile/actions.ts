'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { TEXT_LIMITS } from '@/lib/text-limits';

export async function updateProfile(formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
        redirect('/login');
    }

    const name = String(formData.get('name') || '').trim();
    const bioRaw = String(formData.get('bio') || '').trim();
    const universityIdRaw = String(formData.get('universityId') || '').trim();
    const campusCenterIdRaw = String(formData.get('campusCenterId') || '').trim();
    const customArea = String(formData.get('universityOrArea') || '').trim();

    if (!name) {
        redirect(`/profile?error=${encodeURIComponent('El nombre no puede estar vacío.')}`);
    }
    const tooLong =
        name.length > TEXT_LIMITS.name
            ? `El nombre puede tener como mucho ${TEXT_LIMITS.name} caracteres.`
            : bioRaw.length > TEXT_LIMITS.bio
              ? `La presentación puede tener como mucho ${TEXT_LIMITS.bio} caracteres.`
              : customArea.length > TEXT_LIMITS.area
                ? `La universidad o zona puede tener como mucho ${TEXT_LIMITS.area} caracteres.`
                : null;
    if (tooLong) {
        redirect(`/profile?error=${encodeURIComponent(tooLong)}`);
    }

    let validUniversityId: string | null = null;
    let validCampusCenterId: string | null = null;
    let resolvedLabel: string | null = customArea || null;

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

    await prisma.user.update({
        where: { id: authUser.id },
        data: {
            name,
            bio: bioRaw || null,
            universityId: validUniversityId,
            campusCenterId: validCampusCenterId,
            universityOrArea: resolvedLabel,
        },
    });

    revalidatePath('/', 'layout');
    revalidatePath('/profile');
    redirect('/profile?saved=1');
}