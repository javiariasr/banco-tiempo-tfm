import { describe, expect, it } from 'vitest';
import { ExchangeStatus, HelpOfferStatus, HelpRequestStatus, NotificationType } from '@prisma/client';
import {
    acceptOffer,
    closeHelpRequest,
    createHelpRequest,
    offerHelp,
    withdrawOffer,
} from '@/app/help-requests/actions';
import { cancelExchange, completeExchange } from '@/app/exchanges/actions';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createHelpRequest as createRequestRow, createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { ledgerTypesOf, outcome } from '../helpers/exchanges';

const errorOf = (target: string) => decodeURIComponent(target.split('?error=')[1] ?? '');

function offerForm(message = 'Puedo ayudarte esta semana.') {
    const fd = new FormData();
    fd.set('message', message);
    return fd;
}

/** Petición de `author` con ofertas de `helpers` (en ese orden) */
async function requestWithOffers(helperCount: number, options: { hours?: number; authorHours?: number } = {}) {
    const author = await createUser({ hours: options.authorHours ?? 5 });
    const request = await createRequestRow(author, { hoursOffered: options.hours ?? 1 });
    const helpers = [];
    for (let i = 0; i < helperCount; i++) {
        const helper = await createUser();
        actAs(helper);
        await redirectOf(offerHelp(request.id, offerForm()));
        helpers.push(helper);
    }
    const offers = await prisma.helpOffer.findMany({ where: { requestId: request.id }, orderBy: { createdAt: 'asc' } });
    actAs(author);
    return { author, request, helpers, offers };
}

describe('Publicar una petición «Busco ayuda»', () => {
    const form = (hours: string) => {
        const fd = new FormData();
        fd.set('title', 'Ayuda con estadística');
        fd.set('description', 'Necesito repasar contrastes de hipótesis antes del examen.');
        fd.set('category', 'Académico');
        fd.set('modality', 'ONLINE');
        fd.set('hoursOffered', hours);
        return fd;
    };

    it('se publica sin reservar horas', async () => {
        const author = await createUser({ hours: 2 });
        actAs(author);
        const target = await redirectOf(createHelpRequest({ errors: {} }, form('1.5')));
        const request = await prisma.helpRequest.findFirstOrThrow({ where: { requesterId: author.id } });
        expect(target).toBe(`/help-requests/${request.id}?created=1`);
        expect(request).toMatchObject({ status: HelpRequestStatus.OPEN, hoursOffered: 1.5 });
        expect(await balanceOf(author.id)).toEqual({ availableHours: 2, heldHours: 0 });
    });

    it('no se publica si no hay saldo para pagarla', async () => {
        const author = await createUser({ hours: 1 });
        actAs(author);
        expect(await createHelpRequest({ errors: {} }, form('2'))).toEqual({
            errors: { hoursOffered: 'No tienes horas disponibles suficientes: tu saldo es 1 h.' },
        });
        expect(await prisma.helpRequest.count()).toBe(0);
    });

    it('devuelve los errores del formulario sin publicar', async () => {
        actAs(await createUser());
        const result = await createHelpRequest({ errors: {} }, form('0'));
        expect(Object.keys(result.errors)).toEqual(['hoursOffered']);
        expect(await prisma.helpRequest.count()).toBe(0);
    });
});

describe('Ofrecerse a ayudar', () => {
    it('crea la oferta y avisa a quien pidió ayuda', async () => {
        const { author, request, offers } = await requestWithOffers(1);
        expect(offers).toHaveLength(1);
        expect(offers[0]).toMatchObject({ status: HelpOfferStatus.PENDING, message: 'Puedo ayudarte esta semana.' });
        expect(
            await prisma.notification.count({ where: { userId: author.id, type: NotificationType.HELP_OFFER_RECEIVED } })
        ).toBe(1);
        expect(request.status).toBe(HelpRequestStatus.OPEN);
    });

    it('no se puede ofrecer a una petición propia ni dos veces', async () => {
        const { author, request, helpers } = await requestWithOffers(1);
        actAs(author);
        expect(errorOf(await redirectOf(offerHelp(request.id, offerForm())))).toBe('No puedes ofrecerte a tu propia petición.');
        actAs(helpers[0]);
        expect(errorOf(await redirectOf(offerHelp(request.id, offerForm())))).toBe('Ya te has ofrecido para esta petición.');
        expect(await prisma.helpOffer.count()).toBe(1);
    });

    it('se puede retirar la oferta y volver a ofrecerse', async () => {
        const { request, helpers, offers } = await requestWithOffers(1);
        actAs(helpers[0]);
        expect(await redirectOf(withdrawOffer(offers[0].id))).toBe(`/help-requests/${request.id}`);
        expect((await prisma.helpOffer.findUniqueOrThrow({ where: { id: offers[0].id } })).status).toBe(
            HelpOfferStatus.WITHDRAWN
        );
        expect(await redirectOf(offerHelp(request.id, offerForm('Otra vez')))).toBe(`/help-requests/${request.id}?offered=1`);
        expect(await prisma.helpOffer.findUniqueOrThrow({ where: { id: offers[0].id } })).toMatchObject({
            status: HelpOfferStatus.PENDING,
            message: 'Otra vez',
        });
    });

    it('dos envíos a la vez de la misma persona dejan una sola oferta', async () => {
        const author = await createUser();
        const request = await createRequestRow(author);
        const helper = await createUser();
        actAs(helper);
        const results = await Promise.all([
            outcome(offerHelp(request.id, offerForm())),
            outcome(offerHelp(request.id, offerForm())),
        ]);
        expect(results.filter((r) => r.endsWith('?offered=1'))).toHaveLength(1);
        expect(await prisma.helpOffer.count()).toBe(1);
    });
});

describe('Elegir una oferta', () => {
    it('reserva las horas, crea el intercambio aceptado y avisa a todos los candidatos', async () => {
        const { author, request, helpers, offers } = await requestWithOffers(3, { hours: 2 });
        const target = await redirectOf(acceptOffer(offers[1].id));
        const exchange = await prisma.exchange.findFirstOrThrow({ where: { helpRequestId: request.id } });
        expect(target).toBe(`/exchanges/${exchange.id}`);
        expect(exchange).toMatchObject({
            status: ExchangeStatus.ACCEPTED,
            requesterId: author.id,
            providerId: helpers[1].id,
            hoursAmount: 2,
        });
        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(
            HelpRequestStatus.MATCHED
        );
        expect(await balanceOf(author.id)).toEqual({ availableHours: 3, heldHours: 2 });
        expect(
            await prisma.notification.count({ where: { userId: helpers[1].id, type: NotificationType.HELP_OFFER_ACCEPTED } })
        ).toBe(1);
        for (const other of [helpers[0], helpers[2]]) {
            expect(
                await prisma.notification.count({ where: { userId: other.id, type: NotificationType.HELP_OFFER_NOT_SELECTED } })
            ).toBe(1);
        }
        await expectLedgerBalanced();

        // Al completar cobra la persona elegida
        await completeExchange(exchange.id);
        expect(await balanceOf(helpers[1].id)).toEqual({ availableHours: 7, heldHours: 0 });
        await expectLedgerBalanced();
    });

    it('sin saldo suficiente no cambia nada', async () => {
        // El saldo bajó después de publicar la petición
        const { author, request, offers } = await requestWithOffers(1, { hours: 2, authorHours: 1 });
        expect(errorOf(await redirectOf(acceptOffer(offers[0].id)))).toBe(
            'No tienes horas disponibles suficientes para aceptar esta oferta.'
        );
        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(HelpRequestStatus.OPEN);
        expect((await prisma.helpOffer.findUniqueOrThrow({ where: { id: offers[0].id } })).status).toBe(HelpOfferStatus.PENDING);
        expect(await prisma.exchange.count()).toBe(0);
        expect(await balanceOf(author.id)).toEqual({ availableHours: 1, heldHours: 0 });
        await expectLedgerBalanced();
    });

    it('no se puede elegir una oferta retirada ni la puede elegir otra persona', async () => {
        const { request, helpers, offers } = await requestWithOffers(2);
        actAs(helpers[0]);
        await redirectOf(withdrawOffer(offers[0].id));
        const stranger = await createUser();
        actAs(stranger);
        expect(errorOf(await redirectOf(acceptOffer(offers[1].id)))).toBe('No puedes aceptar esta oferta.');

        const author = await prisma.user.findUniqueOrThrow({ where: { id: request.requesterId } });
        actAs(author);
        expect(errorOf(await redirectOf(acceptOffer(offers[0].id)))).toBe('El ayudante ha retirado su oferta.');
        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(HelpRequestStatus.OPEN);
        expect(await prisma.exchange.count()).toBe(0);
    });

    it('elegir dos ofertas a la vez crea un solo intercambio y reserva una sola vez', async () => {
        const { author, offers } = await requestWithOffers(2);
        const results = await Promise.all([outcome(acceptOffer(offers[0].id)), outcome(acceptOffer(offers[1].id))]);
        expect(results.filter((r) => r.startsWith('redirect:/exchanges/'))).toHaveLength(1);
        expect(await prisma.exchange.count()).toBe(1);
        expect(await balanceOf(author.id)).toEqual({ availableHours: 4, heldHours: 1 });
        expect(await prisma.helpOffer.count({ where: { status: HelpOfferStatus.ACCEPTED } })).toBe(1);
        await expectLedgerBalanced();
    });

    it('si se cancela el intercambio, la petición se reabre y se puede elegir a otra persona', async () => {
        const { author, request, helpers, offers } = await requestWithOffers(2);
        const first = (await redirectOf(acceptOffer(offers[0].id))).replace('/exchanges/', '');
        actAs(helpers[0]);
        await cancelExchange(first);

        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(HelpRequestStatus.OPEN);
        expect((await prisma.helpOffer.findUniqueOrThrow({ where: { id: offers[0].id } })).status).toBe(HelpOfferStatus.WITHDRAWN);
        expect((await prisma.helpOffer.findUniqueOrThrow({ where: { id: offers[1].id } })).status).toBe(HelpOfferStatus.PENDING);
        expect(await balanceOf(author.id)).toEqual({ availableHours: 5, heldHours: 0 });

        actAs(author);
        expect(await redirectOf(acceptOffer(offers[1].id))).toMatch(/^\/exchanges\//);
        expect(await ledgerTypesOf(first)).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE']);
        await expectLedgerBalanced();
    });
});

describe('Cerrar una petición', () => {
    it('solo la cierra su autor y solo si sigue abierta', async () => {
        const { author, request, helpers, offers } = await requestWithOffers(1);
        actAs(helpers[0]);
        expect(errorOf(await redirectOf(closeHelpRequest(request.id)))).toBe(
            'Solo puedes cerrar una petición propia que siga abierta.'
        );
        actAs(author);
        expect(await redirectOf(closeHelpRequest(request.id))).toBe(`/help-requests/${request.id}`);
        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(HelpRequestStatus.CLOSED);
        // Ya cerrada no admite ofertas ni elegir
        expect(errorOf(await redirectOf(acceptOffer(offers[0].id)))).toBe('La petición ya no está abierta.');
    });
});
