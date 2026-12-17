import { ExchangeStatus, NotificationType, Prisma, TransactionType } from '@prisma/client';
import { createNotification } from '@/lib/notifications';
import { transitionExchangeStatus } from '@/lib/exchange-state';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { computeWorkshopSplit, formatHours, hasStarted } from '@/lib/workshops';

/**
 * Liquidación de un intercambio: el solicitante confirma y se pagan las horas
 * reservadas (pasa a COMPLETED). Compartida por «Confirmar entrega y pagar» y
 * por el cierre presencial con QR (Hito 6.5), para que los dos caminos muevan
 * las horas exactamente igual. Debe llamarse dentro de `prisma.$transaction`.
 */
export async function settleExchange(
    tx: Prisma.TransactionClient,
    exchangeId: string,
    requesterId: string,
    options: { inPerson?: boolean } = {}
): Promise<void> {
    const exchange = await tx.exchange.findUnique({
        where: { id: exchangeId },
        include: {
            ...exchangeOriginSelect,
            requester: { select: { name: true } },
        },
    });

    // Solo se paga lo ya aceptado: una solicitud pendiente se cancela, no se paga
    // (Hito 9.3; antes el servidor admitía PENDING aunque la interfaz no lo ofrecía).
    if (!exchange || exchange.requesterId !== requesterId || exchange.status !== ExchangeStatus.ACCEPTED) {
        throw new Error('No se puede completar este intercambio.');
    }

    // Reserva de taller: solo se confirma una vez celebrado, y el pago se reparte
    // entre el ponente y el Fondo Comunitario según las plazas reservadas (N),
    // que quedan congeladas al empezar el taller.
    let providerAmount = exchange.hoursAmount;
    let fundAmount = 0;
    if (exchange.workshopId) {
        const workshop = await tx.workshop.findUnique({
            where: { id: exchange.workshopId },
            select: { scheduledAt: true, bookedCount: true },
        });
        if (!workshop || !hasStarted(workshop.scheduledAt)) {
            throw new Error('Solo puedes confirmar tu asistencia cuando el taller haya empezado.');
        }
        const split = computeWorkshopSplit(exchange.hoursAmount, workshop.bookedCount);
        providerAmount = split.providerPerBooking;
        fundAmount = split.fundPerBooking;
    }

    // Marcar como COMPLETED de forma condicionada ANTES de mover horas: si una
    // cancelación o disputa concurrente cambió el estado, se aborta sin pagar.
    const completed = await transitionExchangeStatus(
        tx,
        exchangeId,
        [ExchangeStatus.ACCEPTED],
        ExchangeStatus.COMPLETED
    );
    if (!completed) {
        throw new Error('El intercambio cambió de estado y no puede completarse.');
    }

    // Confirmado en persona con el QR o el código: queda constancia y el
    // enlace deja de servir (Hito 6.5)
    if (options.inPerson) {
        await tx.exchange.update({
            where: { id: exchangeId },
            data: {
                inPersonVerifiedAt: new Date(),
                checkinTokenHash: null,
                checkinCodeHash: null,
                checkinExpiresAt: null,
            },
        });
    }

    // a) Liberar horas retenidas del solicitante
    await tx.user.update({
        where: { id: exchange.requesterId },
        data: { heldHours: { decrement: exchange.hoursAmount } },
    });

    // b) Acreditar horas disponibles al proveedor (en talleres, su parte)
    await tx.user.update({
        where: { id: exchange.providerId },
        data: { availableHours: { increment: providerAmount } },
    });

    // c) Registrar ambos asientos contables en el libro mayor
    await tx.transaction.createMany({
        data: [
            {
                userId: exchange.requesterId,
                exchangeId: exchange.id,
                type: TransactionType.EXPENSE,
                amount: exchange.hoursAmount,
                description: `Pago completado por: ${getExchangeTitle(exchange)}`,
            },
            {
                userId: exchange.providerId,
                exchangeId: exchange.id,
                type: TransactionType.INCOME,
                amount: providerAmount,
                description: `Cobro recibido por: ${getExchangeTitle(exchange)}`,
            },
            // Excedente del taller al Fondo Comunitario (asiento sin usuario)
            ...(fundAmount > 0
                ? [
                    {
                        userId: null,
                        exchangeId: exchange.id,
                        type: TransactionType.COMMUNITY_RESERVE,
                        amount: fundAmount,
                        description: `Aportación al Fondo Comunitario del taller: ${getExchangeTitle(exchange)}`,
                    },
                ]
                : []),
        ],
    });

    // d) Notificar al proveedor del cobro acreditado
    await createNotification(
        {
            userId: exchange.providerId,
            type: NotificationType.EXCHANGE_COMPLETED,
            title: 'Intercambio completado',
            body: fundAmount > 0
                ? `${exchange.requester.name} ha confirmado su asistencia a «${getExchangeTitle(exchange)}». Has recibido +${formatHours(providerAmount)} y ${formatHours(fundAmount)} han ido al Fondo Comunitario.`
                : options.inPerson
                  ? `${exchange.requester.name} ha confirmado en persona «${getExchangeTitle(exchange)}». Has recibido +${formatHours(providerAmount)}.`
                  : `${exchange.requester.name} ha confirmado «${getExchangeTitle(exchange)}». Has recibido +${formatHours(providerAmount)}.`,
            link: `/exchanges/${exchange.id}`,
        },
        tx
    );
}
