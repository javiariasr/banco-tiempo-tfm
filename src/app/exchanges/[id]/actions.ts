'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { DisputeStatus, ExchangeStatus, NotificationType, UserRole } from '@prisma/client';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { formatHours } from '@/lib/format';

export async function sendMessage(exchangeId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const content = (formData.get('content') as string)?.trim();
    if (!content) return;

    const exchange = await prisma.exchange.findUnique({
        where: { id: exchangeId },
        select: {
            requesterId: true,
            providerId: true,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
        },
    });

    if (
        !exchange ||
        (exchange.requesterId !== user.id && exchange.providerId !== user.id)
    ) {
        redirect('/exchanges');
    }

    const isRequester = exchange.requesterId === user.id;
    const recipientId = isRequester ? exchange.providerId : exchange.requesterId;
    const senderName = isRequester ? exchange.requester.name : exchange.provider.name;
    const preview = content.length > 90 ? `${content.slice(0, 87)}...` : content;

    await prisma.$transaction(async (tx) => {
        await tx.message.create({
            data: {
                exchangeId,
                senderId: user.id,
                content,
            },
        });

        await createNotification(
            {
                userId: recipientId,
                type: NotificationType.NEW_MESSAGE,
                title: `Nuevo mensaje de ${senderName}`,
                body: preview,
                link: `/exchanges/${exchangeId}`,
            },
            tx
        );
    });

    revalidatePath(`/exchanges/${exchangeId}`);
}

export async function scheduleExchange(exchangeId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const rawIso = String(formData.get('scheduledAtIso') || '').trim();
    const rawLocal = String(formData.get('scheduledAt') || '').trim();
    const rawValue = rawIso || rawLocal;

    if (!rawValue) return;

    const scheduledDate = new Date(rawValue);
    if (Number.isNaN(scheduledDate.getTime())) return;

    const exchange = await prisma.exchange.findUnique({
        where: { id: exchangeId },
        select: {
            status: true,
            requesterId: true,
            providerId: true,
            ...exchangeOriginSelect,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
        },
    });

    if (
        !exchange ||
        (exchange.requesterId !== user.id && exchange.providerId !== user.id) ||
        (exchange.status !== ExchangeStatus.PENDING &&
            exchange.status !== ExchangeStatus.ACCEPTED)
    ) {
        redirect('/exchanges');
    }

    // En las reservas de taller la fecha la fija el taller, no cada asistente
    if (exchange.workshop) {
        redirect(`/exchanges/${exchangeId}`);
    }

    const isRequester = exchange.requesterId === user.id;
    const recipientId = isRequester ? exchange.providerId : exchange.requesterId;
    const actorName = isRequester ? exchange.requester.name : exchange.provider.name;

    const formattedDate = new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Madrid',
    }).format(scheduledDate);

    await prisma.$transaction(async (tx) => {
        // Solo se agenda si el intercambio sigue activo (no disputado/cerrado en paralelo)
        const scheduled = await tx.exchange.updateMany({
            where: {
                id: exchangeId,
                status: { in: [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED] },
            },
            data: { scheduledAt: scheduledDate },
        });
        if (scheduled.count === 0) {
            redirect(`/exchanges/${exchangeId}`);
        }

        await createNotification(
            {
                userId: recipientId,
                type: NotificationType.EXCHANGE_SCHEDULED,
                title: 'Sesión programada',
                body: `${actorName} ha fijado fecha para «${getExchangeTitle(exchange)}»: ${formattedDate}.`,
                link: `/exchanges/${exchangeId}`,
            },
            tx
        );
    });

    revalidatePath('/exchanges');
    revalidatePath(`/exchanges/${exchangeId}`);
}

export async function submitReview(exchangeId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const rating = parseInt(formData.get('rating') as string, 10);
    const comment = (formData.get('comment') as string)?.trim() || null;

    if (isNaN(rating) || rating < 1 || rating > 5) return;

    await prisma.$transaction(async (tx) => {
        const exchange = await tx.exchange.findUnique({
            where: { id: exchangeId },
            include: {
                reviews: true,
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
                provider: { select: { name: true } },
            },
        });

        if (
            !exchange ||
            exchange.status !== ExchangeStatus.COMPLETED ||
            (exchange.requesterId !== user.id && exchange.providerId !== user.id)
        ) {
            throw new Error('No se puede valorar este intercambio.');
        }

        // Evitar doble reseña del mismo autor en este intercambio
        const alreadyReviewed = exchange.reviews.some((r) => r.authorId === user.id);
        if (alreadyReviewed) return;

        const targetId =
            exchange.requesterId === user.id ? exchange.providerId : exchange.requesterId;

        // 1. Crear la reseña
        await tx.review.create({
            data: {
                exchangeId,
                authorId: user.id,
                targetId,
                rating,
                comment,
            },
        });

        // 2. Recalcular ratingAvg y ratingCount del usuario valorado
        const targetUser = await tx.user.findUnique({
            where: { id: targetId },
            select: { ratingAvg: true, ratingCount: true },
        });

        if (targetUser) {
            const newCount = targetUser.ratingCount + 1;
            const newAvg =
                (targetUser.ratingAvg * targetUser.ratingCount + rating) / newCount;

            await tx.user.update({
                where: { id: targetId },
                data: {
                    ratingCount: newCount,
                    ratingAvg: Number(newAvg.toFixed(2)),
                },
            });
        }

        // 3. Notificar al usuario valorado
        const authorName =
            exchange.requesterId === user.id
                ? exchange.requester.name
                : exchange.provider.name;

        await createNotification(
            {
                userId: targetId,
                type: NotificationType.NEW_REVIEW,
                title: 'Nueva valoración recibida',
                body: `${authorName} te ha valorado con ${rating} ⭐ en «${getExchangeTitle(exchange)}».`,
                link: `/exchanges/${exchangeId}`,
            },
            tx
        );
    });

    revalidatePath('/', 'layout');
    revalidatePath('/exchanges');
    revalidatePath(`/exchanges/${exchangeId}`);
}

export async function openDispute(exchangeId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const reason = String(formData.get('reason') || '').trim();
    if (reason.length < 10 || reason.length > 1000) {
        redirect(
            `/exchanges/${exchangeId}?error=${encodeURIComponent(
                'El motivo de la disputa debe tener entre 10 y 1000 caracteres.'
            )}`
        );
    }

    await prisma.$transaction(async (tx) => {
        const exchange = await tx.exchange.findUnique({
            where: { id: exchangeId },
            include: {
                dispute: { select: { id: true } },
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
                provider: { select: { name: true } },
            },
        });

        if (
            !exchange ||
            (exchange.requesterId !== user.id && exchange.providerId !== user.id)
        ) {
            redirect('/exchanges');
        }

        if (
            exchange.dispute ||
            (exchange.status !== ExchangeStatus.PENDING &&
                exchange.status !== ExchangeStatus.ACCEPTED)
        ) {
            redirect(
                `/exchanges/${exchangeId}?error=${encodeURIComponent(
                    'Este intercambio ya tiene una disputa o no admite incidencias en su estado actual.'
                )}`
            );
        }

        // Congelar el Escrow de forma condicionada: si el intercambio se completó o
        // canceló en paralelo, no se abre la disputa sobre horas ya movidas.
        const disputed = await transitionExchangeStatus(
            tx,
            exchangeId,
            [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED],
            ExchangeStatus.DISPUTED
        );
        if (!disputed) {
            redirect(
                `/exchanges/${exchangeId}?error=${encodeURIComponent(
                    'El intercambio cambió de estado y ya no admite incidencias.'
                )}`
            );
        }

        await tx.dispute.create({
            data: {
                exchangeId,
                openedById: user.id,
                reason,
                status: DisputeStatus.OPEN,
            },
        });

        const isRequester = exchange.requesterId === user.id;
        const otherUserId = isRequester ? exchange.providerId : exchange.requesterId;
        const actorName = isRequester ? exchange.requester.name : exchange.provider.name;

        await createNotification(
            {
                userId: otherUserId,
                type: NotificationType.EXCHANGE_DISPUTED,
                title: 'Incidencia abierta en intercambio',
                body: `${actorName} ha abierto una disputa en «${getExchangeTitle(exchange)}». Las horas reservadas quedan congeladas hasta que la moderación lo revise.`,
                link: `/exchanges/${exchangeId}`,
            },
            tx
        );

        const admins = await tx.user.findMany({
            where: {
                role: UserRole.ADMIN,
                id: { notIn: [user.id, otherUserId] },
            },
            select: { id: true },
        });

        for (const admin of admins) {
            await createNotification(
                {
                    userId: admin.id,
                    type: NotificationType.EXCHANGE_DISPUTED,
                    title: 'Nueva disputa pendiente de moderación',
                    body: `${actorName} abrió una disputa en «${getExchangeTitle(exchange)}» (${formatHours(exchange.hoursAmount)}).`,
                    link: '/admin/disputes',
                },
                tx
            );
        }
    });

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
    revalidatePath('/admin/disputes');
    redirect(`/exchanges/${exchangeId}?dispute=opened`);
}