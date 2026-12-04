import { ExchangeStatus, Prisma } from '@prisma/client';

/**
 * Transición de estado atómica ("compare-and-set") de un intercambio.
 *
 * Ejecuta un UPDATE condicionado al estado actual. PostgreSQL bloquea la fila y,
 * en READ COMMITTED, reevalúa la condición tras esperar a otra transacción
 * concurrente: solo una de dos peticiones simultáneas consigue el cambio. Debe
 * llamarse como PRIMERA escritura de la transacción, antes de mover saldos, para
 * que la petición perdedora aborte sin haber tocado horas.
 *
 * @returns true si esta transacción ha realizado la transición; false si el
 *          intercambio ya no estaba en ninguno de los estados `from`.
 */
export async function transitionExchangeStatus(
    tx: Prisma.TransactionClient,
    exchangeId: string,
    from: ExchangeStatus[],
    to: ExchangeStatus
): Promise<boolean> {
    const result = await tx.exchange.updateMany({
        where: { id: exchangeId, status: { in: from } },
        data: { status: to },
    });
    return result.count === 1;
}
