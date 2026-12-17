import { ServiceModality } from '@prisma/client';

/**
 * Un intercambio nace de un servicio ofertado (`service`), de una petición del
 * tablón «Busco ayuda» (`helpRequest`) o de una reserva en un taller grupal
 * (`workshop`); siempre de uno solo. Estas utilidades dan el
 * título y la modalidad sin que cada pantalla tenga que distinguir el origen.
 */

/** `select` común para incluir en las consultas de Exchange. */
export const exchangeOriginSelect = {
    service: { select: { id: true, title: true, modality: true } },
    helpRequest: { select: { id: true, title: true, modality: true } },
    workshop: { select: { id: true, title: true, modality: true } },
} as const;

type OriginRef = { title: string; modality?: ServiceModality } | null | undefined;

interface ExchangeOrigin {
    service?: OriginRef;
    helpRequest?: OriginRef;
    workshop?: OriginRef;
}

export function getExchangeTitle(exchange: ExchangeOrigin): string {
    return exchange.service?.title ?? exchange.helpRequest?.title ?? exchange.workshop?.title ?? 'Intercambio';
}

export function getExchangeModality(exchange: ExchangeOrigin): ServiceModality {
    return (
        exchange.service?.modality ??
        exchange.helpRequest?.modality ??
        exchange.workshop?.modality ??
        ServiceModality.ONLINE
    );
}

export function isHelpRequestExchange(exchange: ExchangeOrigin): boolean {
    return !exchange.service && Boolean(exchange.helpRequest);
}

export function isWorkshopExchange(exchange: ExchangeOrigin): boolean {
    return Boolean(exchange.workshop);
}
