'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { formatHours } from '@/lib/format';
import { transferHours, TransferError } from '@/lib/peer-transfer';
import { parseTransferForm, type TransferFormState } from '@/lib/peer-transfer-shared';

/** Transferir horas a otra persona (Hito 7.6). Con useActionState. */
export async function transferHoursToPeer(
    recipientId: string,
    _prev: TransferFormState,
    formData: FormData
): Promise<TransferFormState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const { data, errors } = parseTransferForm(formData);
    if (!data) return { errors, message: 'Revisa los campos marcados.' };

    try {
        await transferHours({ senderId: user.id, recipientId, amount: data.amount, reason: data.reason });
    } catch (error) {
        if (error instanceof TransferError) return { errors: {}, message: error.message };
        console.error('[transferHoursToPeer]', error);
        return { errors: {}, message: 'No se ha podido hacer la transferencia. Inténtalo de nuevo.' };
    }

    revalidatePath(`/users/${recipientId}`);
    revalidatePath('/profile');
    return { errors: {}, success: `Has transferido ${formatHours(data.amount)}.` };
}
