'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { computeCertificateSnapshot, generateVerificationCode, sameSnapshot } from '@/lib/certificates';

export type IssueCertificateState = { error?: string };

/**
 * Emite un Pasaporte de Competencias (Hito 6.2) con los datos de este momento.
 * Si nada ha cambiado desde el último, no crea otro: lo vuelve a ofrecer.
 */
export async function issueCertificate(): Promise<IssueCertificateState> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');

    const snapshot = await computeCertificateSnapshot(user.id);
    if (!snapshot) return { error: 'No se ha encontrado tu cuenta.' };
    if (snapshot.totalHoursProvided <= 0) {
        return {
            error: 'Necesitas al menos un intercambio o un taller completado en el que hayas ayudado para emitir el certificado.',
        };
    }

    const latest = await prisma.competencyCertificate.findFirst({
        where: { userId: user.id },
        orderBy: { issuedAt: 'desc' },
    });

    let certificateId = latest?.id;
    let isNew = false;
    if (!latest || !sameSnapshot(snapshot, latest)) {
        // El código es único: en el improbable caso de colisión se reintenta
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const created = await prisma.competencyCertificate.create({
                    data: {
                        ...snapshot,
                        categoryBreakdown: snapshot.categoryBreakdown as unknown as Prisma.InputJsonValue,
                        verificationCode: generateVerificationCode(),
                        userId: user.id,
                    },
                });
                certificateId = created.id;
                isNew = true;
                break;
            } catch (e) {
                if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') || attempt === 2) throw e;
            }
        }
    }

    revalidatePath('/profile');
    redirect(`/profile?certificado=${certificateId}&nuevo=${isNew ? 1 : 0}#pasaporte`);
}
