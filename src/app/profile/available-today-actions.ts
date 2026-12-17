'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { computeAvailableTodayUntil } from '@/lib/available-today';

/**
 * Activa o apaga «Disponible hoy» (Hito 7.3). La hora de fin la decide el
 * servidor (nunca el navegador): 23:59 de Madrid o 6 horas, lo que llegue antes.
 */
export async function setAvailableToday(enable: boolean) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    // updateMany con isAnonymized: false para no tocar cuentas borradas
    await prisma.user.updateMany({
        where: { id: user.id, isAnonymized: false },
        data: { availableTodayUntil: enable ? computeAvailableTodayUntil() : null },
    });

    revalidatePath('/profile');
    revalidatePath('/');
    revalidatePath(`/users/${user.id}`);
}
