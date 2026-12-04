import { redirect } from 'next/navigation';
import { UserRole } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';

/**
 * Verifica sesión activa y rol ADMIN en base de datos; redirige si no cumple.
 */
export async function requireAdminUser() {
    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
        redirect('/login');
    }

    const dbUser = await prisma.user.findUnique({
        where: { id: authUser.id },
        select: { id: true, name: true, email: true, role: true },
    });

    if (!dbUser || dbUser.role !== UserRole.ADMIN) {
        redirect('/');
    }

    return dbUser;
}
