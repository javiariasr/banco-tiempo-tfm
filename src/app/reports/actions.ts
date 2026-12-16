'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { NotificationType, Prisma, ReportReason, UserRole } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { REPORT_DETAILS_MAX, REPORT_REASON_LABELS } from '@/lib/reports';
import { RATE_LIMIT_MESSAGES, consumeRateLimit } from '@/lib/rate-limit';

export type ReportTargetType = 'service' | 'helpRequest';

const VALID_REASONS = new Set<string>(Object.values(ReportReason));

/**
 * Denunciar un servicio o una petición «Busco ayuda». Cualquier usuario con
 * sesión puede hacerlo, salvo sobre su propio contenido, y solo una vez por
 * contenido. Avisa a todos los administradores.
 */
export async function createReport(targetType: ReportTargetType, targetId: string, formData: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const basePath = targetType === 'service' ? `/services/${targetId}` : `/help-requests/${targetId}`;
    const fail = (message: string): never => redirect(`${basePath}?error=${encodeURIComponent(message)}`);

    const reasonRaw = String(formData.get('reason') || '');
    const details = String(formData.get('details') || '').trim() || null;

    if (!VALID_REASONS.has(reasonRaw)) {
        fail('Selecciona un motivo para la denuncia.');
    }
    if (details && details.length > REPORT_DETAILS_MAX) {
        fail(`El detalle no puede superar los ${REPORT_DETAILS_MAX} caracteres.`);
    }
    const reason = reasonRaw as ReportReason;

    // Comprobar que el contenido existe y no es del propio denunciante
    const content =
        targetType === 'service'
            ? await prisma.service.findUnique({ where: { id: targetId }, select: { title: true, providerId: true } })
                .then((s) => (s ? { title: s.title, authorId: s.providerId } : null))
            : await prisma.helpRequest.findUnique({ where: { id: targetId }, select: { title: true, requesterId: true } })
                .then((h) => (h ? { title: h.title, authorId: h.requesterId } : null));

    if (!content) {
        redirect('/');
    }
    if (content.authorId === user.id) {
        fail('No puedes denunciar tu propio contenido.');
    }
    if (!(await consumeRateLimit(user.id, 'report'))) {
        fail(RATE_LIMIT_MESSAGES.report);
    }

    let duplicate = false;
    try {
        await prisma.$transaction(async (tx) => {
            const report = await tx.report.create({
                data: {
                    reason,
                    details,
                    reporterId: user.id,
                    ...(targetType === 'service' ? { serviceId: targetId } : { helpRequestId: targetId }),
                },
            });

            const admins = await tx.user.findMany({
                where: { role: UserRole.ADMIN },
                select: { id: true },
            });
            const kind = targetType === 'service' ? 'el servicio' : 'la petición';
            for (const admin of admins) {
                await createNotification(
                    {
                        userId: admin.id,
                        type: NotificationType.REPORT_CREATED,
                        title: 'Nueva denuncia de contenido',
                        body: `Han denunciado ${kind} «${content.title}» por: ${REPORT_REASON_LABELS[reason]}.`,
                        link: `/admin/reports#${report.id}`,
                    },
                    tx
                );
            }
        });
    } catch (error) {
        // @@unique([reporterId, serviceId]) / ([reporterId, helpRequestId])
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            duplicate = true;
        } else {
            throw error;
        }
    }

    if (duplicate) {
        fail('Ya habías denunciado este contenido. Lo está revisando el equipo de moderación.');
    }

    revalidatePath('/', 'layout');
    redirect(`${basePath}?reported=1`);
}
