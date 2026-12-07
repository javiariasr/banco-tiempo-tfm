'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
    HelpRequestStatus,
    NotificationType,
    ReportStatus,
    ServiceStatus,
} from '@prisma/client';
import { requireAdminUser } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/notifications';
import { REPORT_NOTE_MAX } from '@/lib/reports';

class ModerationError extends Error {}

/**
 * Resuelve una denuncia. Nunca borra contenido:
 * - `dismiss`: la denuncia se desestima y se avisa a quien la envió.
 * - `remove`: el servicio pasa a BLOCKED o la petición a CLOSED; se cierran como
 *   ACTION_TAKEN todas las denuncias abiertas sobre ese mismo contenido y se avisa
 *   al autor y a todos los denunciantes.
 */
export async function resolveReport(reportId: string, formData: FormData) {
    const admin = await requireAdminUser();

    const decision = String(formData.get('decision') || '');
    const note = String(formData.get('note') || '').trim() || null;

    if (decision !== 'dismiss' && decision !== 'remove') {
        redirect(`/admin/reports?error=${encodeURIComponent('Decisión no válida.')}`);
    }
    if (note && note.length > REPORT_NOTE_MAX) {
        redirect(
            `/admin/reports?error=${encodeURIComponent(`La nota no puede superar los ${REPORT_NOTE_MAX} caracteres.`)}`
        );
    }

    let errorMessage: string | null = null;

    try {
        await prisma.$transaction(async (tx) => {
            const report = await tx.report.findUnique({
                where: { id: reportId },
                include: {
                    service: { select: { id: true, title: true, providerId: true } },
                    helpRequest: { select: { id: true, title: true, requesterId: true, status: true } },
                },
            });
            if (!report) {
                throw new ModerationError('La denuncia no existe.');
            }

            const content = report.service
                ? { kind: 'el servicio', title: report.service.title, authorId: report.service.providerId, link: `/services/${report.service.id}` }
                : report.helpRequest
                    ? { kind: 'la petición', title: report.helpRequest.title, authorId: report.helpRequest.requesterId, link: `/help-requests/${report.helpRequest.id}` }
                    : null;
            if (!content) {
                throw new ModerationError('El contenido denunciado ya no existe.');
            }

            const resolution = {
                resolutionNote: note,
                resolvedAt: new Date(),
                resolvedById: admin.id,
            };

            if (decision === 'dismiss') {
                // Reclamar la denuncia de forma condicionada: un doble envío no la resuelve dos veces
                const claimed = await tx.report.updateMany({
                    where: { id: report.id, status: ReportStatus.OPEN },
                    data: { status: ReportStatus.DISMISSED, ...resolution },
                });
                if (claimed.count === 0) {
                    throw new ModerationError('Esta denuncia ya estaba resuelta.');
                }

                await createNotification(
                    {
                        userId: report.reporterId,
                        type: NotificationType.REPORT_RESOLVED,
                        title: 'Tu denuncia ha sido revisada',
                        body: `Moderación ha revisado tu denuncia sobre ${content.kind} «${content.title}» y no ha encontrado motivos para retirarlo.${note ? ` Nota: ${note}` : ''}`,
                        link: content.link,
                    },
                    tx
                );
                return;
            }

            // decision === 'remove'. Primera escritura: reclamar esta denuncia de forma
            // condicionada; de dos administradores actuando a la vez, solo uno sigue.
            const claimed = await tx.report.updateMany({
                where: { id: report.id, status: ReportStatus.OPEN },
                data: { status: ReportStatus.ACTION_TAKEN, ...resolution },
            });
            if (claimed.count === 0) {
                throw new ModerationError('Esta denuncia ya estaba resuelta.');
            }

            // Retirar el contenido (sin borrarlo)
            if (report.service) {
                await tx.service.update({
                    where: { id: report.service.id },
                    data: { status: ServiceStatus.BLOCKED },
                });
            } else if (report.helpRequest) {
                if (report.helpRequest.status === HelpRequestStatus.MATCHED) {
                    throw new ModerationError(
                        'La petición tiene un intercambio en marcha: no se puede retirar. Si hay un problema entre las partes, debe gestionarse como disputa.'
                    );
                }
                // OPEN → CLOSED de forma condicionada (si el autor la asigna a la vez, se aborta)
                if (report.helpRequest.status === HelpRequestStatus.OPEN) {
                    const closed = await tx.helpRequest.updateMany({
                        where: { id: report.helpRequest.id, status: HelpRequestStatus.OPEN },
                        data: { status: HelpRequestStatus.CLOSED },
                    });
                    if (closed.count === 0) {
                        throw new ModerationError('La petición ha cambiado de estado. Vuelve a intentarlo.');
                    }
                }
            }

            // Cerrar todas las denuncias abiertas sobre el mismo contenido
            const sameContent = report.service
                ? { serviceId: report.service.id }
                : { helpRequestId: report.helpRequest!.id };
            const otherOpen = await tx.report.findMany({
                where: { ...sameContent, status: ReportStatus.OPEN },
                select: { id: true, reporterId: true },
            });
            await tx.report.updateMany({
                where: { id: { in: otherOpen.map((r) => r.id) }, status: ReportStatus.OPEN },
                data: { status: ReportStatus.ACTION_TAKEN, ...resolution },
            });
            const openReports = [{ id: report.id, reporterId: report.reporterId }, ...otherOpen];

            await createNotification(
                {
                    userId: content.authorId,
                    type: NotificationType.CONTENT_REMOVED,
                    title: 'Contenido retirado por moderación',
                    body: `Moderación ha retirado ${content.kind} «${content.title}» por incumplir las normas de la comunidad.${note ? ` Motivo: ${note}` : ''}`,
                    link: content.link,
                },
                tx
            );
            for (const reporterId of new Set(openReports.map((r) => r.reporterId))) {
                await createNotification(
                    {
                        userId: reporterId,
                        type: NotificationType.REPORT_RESOLVED,
                        title: 'Tu denuncia ha sido atendida',
                        body: `Gracias por avisar: moderación ha retirado ${content.kind} «${content.title}».`,
                        link: content.link,
                    },
                    tx
                );
            }
        });
    } catch (error) {
        errorMessage =
            error instanceof ModerationError
                ? error.message
                : 'No se ha podido resolver la denuncia. Inténtalo de nuevo.';
    }

    if (errorMessage) {
        redirect(`/admin/reports?error=${encodeURIComponent(errorMessage)}`);
    }

    revalidatePath('/', 'layout');
    redirect('/admin/reports?resolved=1');
}
