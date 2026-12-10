import { prisma } from '@/lib/prisma';
import { getExchangeTitle, exchangeOriginSelect } from '@/lib/exchange-display';

/**
 * Exportación de los datos de una cuenta (Hito 6.4): derechos de acceso
 * (art. 15 RGPD) y portabilidad (art. 20). Formato JSON legible por máquina y
 * con claves en castellano, para que también lo entienda una persona.
 *
 * Incluye todo lo que la plataforma guarda asociado a la cuenta. De las demás
 * personas solo aparece lo que ya ves en la aplicación (su nombre en tus
 * intercambios y reseñas), nunca su correo.
 */
export async function buildAccountExport(userId: string) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
            university: { select: { name: true, acronym: true } },
            campusCenter: { select: { name: true, municipality: true } },
        },
    });
    if (!user) return null;

    const [
        services,
        helpRequests,
        helpOffers,
        workshops,
        exchanges,
        messages,
        reviewsWritten,
        reviewsReceived,
        transactions,
        notifications,
        reports,
        disputes,
        certificates,
    ] = await Promise.all([
        prisma.service.findMany({ where: { providerId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.helpRequest.findMany({ where: { requesterId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.helpOffer.findMany({
            where: { helperId: userId },
            include: { request: { select: { title: true } } },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.workshop.findMany({ where: { providerId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.exchange.findMany({
            where: { OR: [{ requesterId: userId }, { providerId: userId }] },
            include: {
                ...exchangeOriginSelect,
                requester: { select: { name: true } },
                provider: { select: { name: true } },
            },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.message.findMany({ where: { senderId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.review.findMany({
            where: { authorId: userId },
            include: { target: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.review.findMany({
            where: { targetId: userId },
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.transaction.findMany({
            where: { userId },
            include: { counterpart: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
        prisma.report.findMany({ where: { reporterId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.dispute.findMany({ where: { openedById: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.competencyCertificate.findMany({ where: { userId }, orderBy: { issuedAt: 'asc' } }),
    ]);

    return {
        exportacion: {
            generadaEl: new Date().toISOString(),
            plataforma: 'ChronoShare — Banco de Tiempo Universitario',
            nota: 'Datos asociados a tu cuenta (arts. 15 y 20 del RGPD). Las horas se expresan en horas decimales.',
        },
        cuenta: {
            id: user.id,
            nombre: user.name,
            correo: user.email,
            biografia: user.bio,
            universidad: user.university ? user.university.acronym || user.university.name : null,
            centro: user.campusCenter ? `${user.campusCenter.name} (${user.campusCenter.municipality})` : null,
            comunidad: user.universityId ? null : user.universityOrArea,
            rol: user.role,
            horasDisponibles: user.availableHours,
            horasReservadas: user.heldHours,
            valoracionMedia: user.ratingAvg,
            numeroDeValoraciones: user.ratingCount,
            privacidadAceptadaEl: user.privacyAcceptedAt?.toISOString() ?? null,
            disponibleHoyHasta: user.availableTodayUntil?.toISOString() ?? null,
            // Telegram (Hito 7.5): solo el id del chat, nunca el teléfono
            telegram: {
                vinculado: Boolean(user.telegramChatId),
                idDelChat: user.telegramChatId,
                avisos: user.telegramNotifyEvents,
                resumenSemanal: user.telegramWeeklyDigest,
                horasDeSilencio:
                    user.telegramQuietStartHour != null && user.telegramQuietEndHour != null
                        ? { desde: user.telegramQuietStartHour, hasta: user.telegramQuietEndHour }
                        : null,
            },
            creadaEl: user.createdAt.toISOString(),
        },
        servicios: services.map((s) => ({
            id: s.id,
            titulo: s.title,
            descripcion: s.description,
            categoria: s.category,
            horas: s.hoursCost,
            modalidad: s.modality,
            estado: s.status,
            creadoEl: s.createdAt.toISOString(),
        })),
        peticionesDeAyuda: helpRequests.map((r) => ({
            id: r.id,
            titulo: r.title,
            descripcion: r.description,
            categoria: r.category,
            horasOfrecidas: r.hoursOffered,
            modalidad: r.modality,
            estado: r.status,
            creadaEl: r.createdAt.toISOString(),
        })),
        ofertasDeAyuda: helpOffers.map((o) => ({
            id: o.id,
            peticion: o.request.title,
            mensaje: o.message,
            estado: o.status,
            creadaEl: o.createdAt.toISOString(),
        })),
        talleres: workshops.map((w) => ({
            id: w.id,
            titulo: w.title,
            descripcion: w.description,
            categoria: w.category,
            modalidad: w.modality,
            duracionHoras: w.durationHours,
            plazas: w.maxParticipants,
            plazasReservadas: w.bookedCount,
            fecha: w.scheduledAt.toISOString(),
            estado: w.status,
        })),
        intercambios: exchanges.map((e) => ({
            id: e.id,
            titulo: getExchangeTitle(e),
            tuPapel: e.requesterId === userId ? 'solicitante' : 'proveedor',
            otraPersona: e.requesterId === userId ? e.provider.name : e.requester.name,
            horas: e.hoursAmount,
            estado: e.status,
            notas: e.notes,
            programadoPara: e.scheduledAt?.toISOString() ?? null,
            creadoEl: e.createdAt.toISOString(),
        })),
        mensajesEnviados: messages.map((m) => ({
            intercambio: m.exchangeId,
            texto: m.content,
            enviadoEl: m.createdAt.toISOString(),
            // Propuestas de horario (Hito 7.2)
            ...(m.type === 'SCHEDULE_PROPOSAL'
                ? {
                      huecosPropuestos: m.proposedSlots.map((d) => d.toISOString()),
                      estadoPropuesta: m.proposalStatus,
                      huecoElegido: m.selectedSlot?.toISOString() ?? null,
                  }
                : {}),
        })),
        reseñasEscritas: reviewsWritten.map((r) => ({
            intercambio: r.exchangeId,
            sobre: r.target.name,
            puntuacion: r.rating,
            comentario: r.comment,
            fecha: r.createdAt.toISOString(),
        })),
        reseñasRecibidas: reviewsReceived.map((r) => ({
            intercambio: r.exchangeId,
            de: r.author.name,
            puntuacion: r.rating,
            comentario: r.comment,
            fecha: r.createdAt.toISOString(),
        })),
        movimientosDeHoras: transactions.map((t) => ({
            tipo: t.type,
            horas: t.amount,
            concepto: t.description,
            intercambio: t.exchangeId,
            ...(t.counterpart ? { otraPersona: t.counterpart.name } : {}),
            fecha: t.createdAt.toISOString(),
        })),
        notificaciones: notifications.map((n) => ({
            tipo: n.type,
            titulo: n.title,
            texto: n.body,
            leida: n.isRead,
            fecha: n.createdAt.toISOString(),
        })),
        denunciasRealizadas: reports.map((r) => ({
            motivo: r.reason,
            detalle: r.details,
            estado: r.status,
            fecha: r.createdAt.toISOString(),
        })),
        certificados: certificates.map((c) => ({
            codigo: c.verificationCode,
            emitidoEl: c.issuedAt.toISOString(),
            nombre: c.snapshotName,
            universidad: c.snapshotUniversity,
            centro: c.snapshotCenter,
            horasDeAyuda: c.totalHoursProvided,
            intercambios: c.totalExchangesCount,
            talleres: c.totalWorkshopsCount,
            confirmadosEnPersona: c.inPersonVerifiedCount,
            desglose: c.categoryBreakdown,
        })),
        disputasAbiertas: disputes.map((d) => ({
            intercambio: d.exchangeId,
            motivo: d.reason,
            estado: d.status,
            resolucion: d.resolutionNote,
            fecha: d.createdAt.toISOString(),
        })),
    };
}
