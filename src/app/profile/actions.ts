'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';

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