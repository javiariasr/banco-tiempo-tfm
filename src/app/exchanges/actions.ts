'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { settleExchange } from '@/lib/exchange-settlement';
import { ExchangeActionError, acceptExchangeAs, cancelExchangeAs } from '@/lib/exchange-actions';

// 1. El proveedor acepta la solicitud (pasa de PENDING a ACCEPTED)
export async function acceptExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    try {
        await acceptExchangeAs(user.id, exchangeId);
    } catch (err) {
        if (err instanceof ExchangeActionError && err.kind === 'notAllowed') redirect('/exchanges');
        throw err;
    }

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}

// 2. El solicitante confirma que el servicio se realizó (pasa a COMPLETED y transfiere horas)
export async function completeExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await prisma.$transaction((tx) => settleExchange(tx, exchangeId, user.id));

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}

// 3. Cancelación por cualquiera de las partes (pasa a CANCELLED y devuelve horas retenidas)
export async function cancelExchange(exchangeId: string) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    await cancelExchangeAs(user.id, exchangeId);

    revalidatePath('/', 'layout');
    revalidatePath(`/exchanges/${exchangeId}`);
}