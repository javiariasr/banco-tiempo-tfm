'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { parseServiceForm, type ServiceFormState } from '@/lib/service-form';
import { RATE_LIMIT_MESSAGES, consumeRateLimit } from '@/lib/rate-limit';

/**
 * Alta de servicio. Con useActionState: si algo no es válido devuelve los
 * errores por campo y el formulario conserva lo escrito (Hito 5, S-04).
 */
export async function createService(_prev: ServiceFormState, formData: FormData): Promise<ServiceFormState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const { data, errors } = parseServiceForm(formData);
    if (!data) {
        return { errors, message: 'Revisa los campos marcados.' };
    }
    if (!(await consumeRateLimit(user.id, 'publish'))) {
        return { errors: {}, message: RATE_LIMIT_MESSAGES.publish };
    }

    const service = await prisma.service.create({
        data: { ...data, providerId: user.id },
        select: { id: true },
    });

    revalidatePath('/');
    revalidatePath(`/users/${user.id}`);
    redirect(`/services/${service.id}?created=1`);
}
