import { ServiceModality } from '@prisma/client';
import { requestExchange } from '@/app/services/[id]/actions';
import { acceptExchange } from '@/app/exchanges/actions';
import { prisma } from '@/lib/prisma';
import { actAs } from './session';
import { createService, createUser } from './factories';
import { redirectOf } from './assertions';

/**
 * Prepara un intercambio con las mismas acciones que usa la web: alguien
 * solicita un servicio (se reservan sus horas) y, si se pide, quien lo presta
 * lo acepta.
 */
export async function setupExchange(
    options: { hoursCost?: number; modality?: ServiceModality; accept?: boolean; requesterHours?: number } = {}
) {
    const { hoursCost = 1, modality = ServiceModality.ONLINE, accept = false, requesterHours = 5 } = options;
    const provider = await createUser();
    const requester = await createUser({ hours: requesterHours });
    const service = await createService(provider, { hoursCost, modality });

    actAs(requester);
    const target = await redirectOf(requestExchange(service.id));
    const exchangeId = target.replace('/exchanges/', '');

    if (accept) {
        actAs(provider);
        await acceptExchange(exchangeId);
    }
    actAs(null);
    return { provider, requester, service, exchangeId };
}

export async function exchangeOf(id: string) {
    return prisma.exchange.findUniqueOrThrow({ where: { id } });
}

/** Asientos del libro mayor de un intercambio, por tipo */
export async function ledgerTypesOf(exchangeId: string): Promise<string[]> {
    const rows = await prisma.transaction.findMany({ where: { exchangeId }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => r.type).sort();
}

/**
 * Resultado de una acción para las pruebas de simultaneidad: 'ok', la
 * dirección a la que redirige o el mensaje del error.
 */
export async function outcome(action: Promise<unknown>): Promise<string> {
    try {
        await action;
        return 'ok';
    } catch (error) {
        const digest = (error as { digest?: unknown })?.digest;
        if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT')) return `redirect:${digest.split(';')[2]}`;
        return `error:${(error as Error).message}`;
    }
}
