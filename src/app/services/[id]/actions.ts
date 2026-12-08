'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { ServiceStatus, ExchangeStatus, TransactionType, NotificationType } from '@prisma/client';
import { createNotification } from '@/lib/notifications';
import { formatHours } from '@/lib/format';

import { parseServiceForm, type ServiceFormState } from '@/lib/service-form';

/**
 * Edición de servicio. Con useActionState: si algo no es válido devuelve los
 * errores por campo y el formulario conserva lo escrito (Hito 5, S-04).
 */
export async function updateService(
    serviceId: string,
    _prev: ServiceFormState,
    formData: FormData
): Promise<ServiceFormState> {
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

    const { data, errors } = parseServiceForm(formData);
    if (!data) {
        return { errors, message: 'Revisa los campos marcados.' };
    }

    await prisma.service.update({
        where: { id: serviceId },
        data,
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