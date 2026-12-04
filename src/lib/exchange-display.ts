import { ServiceModality } from '@prisma/client';

/**
 * Un intercambio nace de un servicio ofertado (`service`) o de una petición del
 * tablón «Busco ayuda» (`helpRequest`), nunca de ambos. Estas utilidades dan el
 * título y la modalidad sin que cada pantalla tenga que distinguir el origen.
 */

/** `select` común para incluir en las consultas de Exchange. */
export const exchangeOriginSelect = {
    service: { select: { id: true, title: true, modality: true } },
    helpRequest: { select: { id: true, title: true, modality: true } },
} as const;

type OriginRef = { title: string; modality?: ServiceModality } | null | undefined;

interface ExchangeOrigin {
    service?: OriginRef;
    helpRequest?: OriginRef;
}

export function getExchangeTitle(exchange: ExchangeOrigin): string {
    return exchange.service?.title ?? exchange.helpRequest?.title ?? 'Intercambio';
}

export function getExchangeModality(exchange: ExchangeOrigin): ServiceModality {
    return (
        exchange.service?.modality ?? exchange.helpRequest?.modality ?? ServiceModality.ONLINE
    );
}

export function isHelpRequestExchange(exchange: ExchangeOrigin): boolean {
    return !exchange.service && Boolean(exchange.helpRequest);
}
