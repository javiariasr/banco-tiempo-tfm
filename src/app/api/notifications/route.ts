import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';

/**
 * Devuelve las últimas notificaciones y el contador de no leídas del usuario autenticado.
 */
export async function GET() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const [notifications, unreadCount] = await Promise.all([
        prisma.notification.findMany({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' },
            take: 15,
        }),
        prisma.notification.count({
            where: { userId: user.id, isRead: false },
        }),
    ]);

    return NextResponse.json(
        { notifications, unreadCount },
        { headers: { 'Cache-Control': 'private, no-store' } }
    );
}
