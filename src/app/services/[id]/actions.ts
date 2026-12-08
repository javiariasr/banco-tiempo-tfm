'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { ServiceStatus, ServiceModality, ExchangeStatus, TransactionType, NotificationType } from '@prisma/client';
import { createNotification } from '@/lib/notifications';
import { formatHours } from '@/lib/format';

const ALLOWED_CATEGORIES = ['Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'];

export async function updateService(serviceId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const existing = await prisma.service.findUnique({
        where: { id: serviceId },
        select: { providerId: true },
    });

    if (!existing || existing.providerId !== user.id) {
        redirect('/');
    }

    const title = String(formData.get('title') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const category = String(formData.get('category') || '').trim();
    const modalityRaw = String(formData.get('modality') || '');
    const hoursCostRaw = Number(formData.get('hoursCost'));

    if (title.length < 5 || title.length > 100) {
        redirect(`/services/${serviceId}/edit?error=${encodeURIComponent('El título debe tener entre 5 y 100 caracteres.')}`);
    }

    if (description.length < 15 || description.length > 1500) {
        redirect(`/services/${serviceId}/edit?error=${encodeURIComponent('La descripción debe tener entre 15 y 1500 caracteres.')}`);
    }

    if (!ALLOWED_CATEGORIES.includes(category)) {
        redirect(`/services/${serviceId}/edit?error=${encodeURIComponent('Selecciona una categoría válida.')}`);
    }

    if (modalityRaw !== ServiceModality.ONLINE && modalityRaw !== ServiceModality.IN_PERSON) {
        redirect(`/services/${serviceId}/edit?error=${encodeURIComponent('Selecciona una modalidad válida.')}`);
    }

    if (Number.isNaN(hoursCostRaw) || hoursCostRaw < 0.5 || hoursCostRaw > 10) {
        redirect(`/services/${serviceId}/edit?error=${encodeURIComponent('El coste debe estar entre 0.5 y 10 horas.')}`);
    }

    await prisma.service.update({
        where: { id: serviceId },
        data: {
            title,
            description,
            category,
            modality: modalityRaw,
            hoursCost: Math.round(hoursCostRaw * 2) / 2,
        },
    });

    revalidatePath('/');
    revalidatePath(`/services/${serviceId}`);
    revalidatePath(`/users/${user.id}`);
    redirect(`/services/${serviceId}?updated=1`);
}

export async function toggleServiceStatus(serviceId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const service = await prisma.service.findUnique({
        where: { id: serviceId },
        select: { providerId: true, status: true },
    });

    if (!service || service.providerId !== user.id) {
        redirect('/');
    }

    // Un servicio retirado por moderación (BLOCKED) no puede reactivarlo su autor
    if (service.status === ServiceStatus.BLOCKED) {
        redirect(
            `/services/${serviceId}?error=${encodeURIComponent('Este servicio ha sido retirado por moderación y no se puede reactivar.')}`
        );
    }

    const nextStatus =
        service.status === ServiceStatus.ACTIVE
            ? ServiceStatus.PAUSED
            : ServiceStatus.ACTIVE;

    // Cambio condicionado al estado leído: si moderación lo bloquea a la vez,
    // el autor no puede «desbloquearlo» con este botón.
    await prisma.service.updateMany({
        where: { id: serviceId, status: service.status },
        data: { status: nextStatus },
    });

    revalidatePath('/');
    revalidatePath(`/services/${serviceId}`);
    revalidatePath(`/users/${user.id}`);
}

export async function requestExchange(serviceId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const service = await prisma.service.findUnique({
        where: { id: serviceId },
    });

    if (!service || service.status !== ServiceStatus.ACTIVE || service.providerId === user.id) {
        redirect(`/services/${serviceId}`);
    }

    // Transacción atómica Escrow: verifica saldo, retiene horas, crea Exchange y registra movimiento
    const exchange = await prisma.$transaction(async (tx) => {
        const requester = await tx.user.findUnique({
            where: { id: user.id },
            select: { name: true },
        });

        if (!requester) {
            throw new Error('Usuario no encontrado.');
        }

        // 1. Mover horas de disponibles a retenidas (Escrow) con comprobación de saldo
        //    atómica: el UPDATE solo se aplica si availableHours sigue siendo suficiente,
        //    evitando el doble gasto con solicitudes simultáneas.
        const held = await tx.user.updateMany({
            where: { id: user.id, availableHours: { gte: service.hoursCost } },
            data: {
                availableHours: { decrement: service.hoursCost },
                heldHours: { increment: service.hoursCost },
            },
        });
        if (held.count === 0) {
            throw new Error('Saldo insuficiente para solicitar este servicio.');
        }

        // 2. Crear el intercambio en estado PENDING
        const newExchange = await tx.exchange.create({
            data: {
                serviceId: service.id,
                requesterId: user.id,
                providerId: service.providerId,
                hoursAmount: service.hoursCost,
                status: ExchangeStatus.PENDING,
            },
        });

        // 3. Registrar asiento contable de retención
        await tx.transaction.create({
            data: {
                userId: user.id,
                exchangeId: newExchange.id,
                type: TransactionType.ESCROW_HOLD,
                amount: service.hoursCost,
                description: `Retención Escrow por solicitud: ${service.title}`,
            },
        });

        // 4. Notificar al proveedor
        await createNotification(
            {
                userId: service.providerId,
                type: NotificationType.EXCHANGE_REQUESTED,
                title: 'Nueva solicitud de intercambio',
                body: `${requester.name} ha solicitado «${service.title}» (${formatHours(service.hoursCost)}).`,
                link: `/exchanges/${newExchange.id}`,
            },
            tx
        );

        return newExchange;
    });

    revalidatePath('/', 'layout');
    redirect(`/exchanges/${exchange.id}`);
}