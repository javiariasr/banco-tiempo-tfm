'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';

/**
 * Marca una notificación del usuario autenticado como leída.
 */
export async function markNotificationRead(notificationId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await prisma.notification.updateMany({
        where: {
            id: notificationId,
            userId: user.id,
            isRead: false,
        },
        data: { isRead: true },
    });

    revalidatePath('/', 'layout');
}

/**
 * Marca todas las notificaciones pendientes del usuario autenticado como leídas.
 */
export async function markAllNotificationsRead() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await prisma.notification.updateMany({
        where: {
            userId: user.id,
            isRead: false,
        },
        data: { isRead: true },
    });

    revalidatePath('/', 'layout');
}
