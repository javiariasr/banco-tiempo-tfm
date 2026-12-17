import { describe, expect, it } from 'vitest';
import { ExchangeStatus, NotificationType, ServiceStatus } from '@prisma/client';
import { requestExchange } from '@/app/services/[id]/actions';
import { acceptExchange, cancelExchange, completeExchange } from '@/app/exchanges/actions';
import { submitReview } from '@/app/exchanges/[id]/actions';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createService, createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { exchangeOf, ledgerTypesOf, setupExchange } from '../helpers/exchanges';

const notificationsOf = (userId: string, type: NotificationType) =>
    prisma.notification.count({ where: { userId, type } });

describe('Solicitar un servicio', () => {
    it('reserva las horas, crea el intercambio pendiente y avisa a quien lo presta', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ hoursCost: 1.5 });
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.PENDING);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3.5, heldHours: 1.5 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD']);
        expect(await notificationsOf(provider.id, NotificationType.EXCHANGE_REQUESTED)).toBe(1);
        await expectLedgerBalanced();
    });

    it('con saldo insuficiente no reserva nada ni crea el intercambio', async () => {
        const provider = await createUser();
        const requester = await createUser({ hours: 1 });
        const service = await createService(provider, { hoursCost: 1.5 });
        actAs(requester);
        await expect(requestExchange(service.id)).rejects.toThrow('Saldo insuficiente para solicitar este servicio.');
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 1, heldHours: 0 });
        expect(await prisma.exchange.count()).toBe(0);
        expect(await prisma.notification.count()).toBe(0);
        await expectLedgerBalanced();
    });

    it('con el saldo justo se puede solicitar y se queda a cero', async () => {
        const { requester } = await setupExchange({ hoursCost: 2, requesterHours: 2 });
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 0, heldHours: 2 });
    });

    it('no se puede solicitar un servicio propio, pausado, retirado o inexistente', async () => {
        const provider = await createUser();
        const other = await createUser();
        const own = await createService(provider);
        const paused = await createService(other, { status: ServiceStatus.PAUSED });
        const blocked = await createService(other, { status: ServiceStatus.BLOCKED });
        actAs(provider);
        for (const id of [own.id, paused.id, blocked.id, 'no-existe']) {
            expect(await redirectOf(requestExchange(id))).toBe(`/services/${id}`);
        }
        expect(await prisma.exchange.count()).toBe(0);
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 5, heldHours: 0 });
    });
});

describe('Aceptar', () => {
    it('quien presta el servicio acepta y se avisa a quien lo pidió', async () => {
        const { provider, requester, exchangeId } = await setupExchange();
        actAs(provider);
        await acceptExchange(exchangeId);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
        expect(await notificationsOf(requester.id, NotificationType.EXCHANGE_ACCEPTED)).toBe(1);
        // Aceptar no mueve horas
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 4, heldHours: 1 });
        await expectLedgerBalanced();
    });

    it('nadie más puede aceptar, y no se acepta dos veces', async () => {
        const { provider, requester, exchangeId } = await setupExchange();
        const stranger = await createUser();
        for (const who of [requester, stranger]) {
            actAs(who);
            expect(await redirectOf(acceptExchange(exchangeId))).toBe('/exchanges');
        }
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.PENDING);

        actAs(provider);
        await acceptExchange(exchangeId);
        expect(await redirectOf(acceptExchange(exchangeId))).toBe('/exchanges');
        expect(await notificationsOf(requester.id, NotificationType.EXCHANGE_ACCEPTED)).toBe(1);
    });

    it('sin sesión lleva a iniciar sesión', async () => {
        const { exchangeId } = await setupExchange();
        expect(await redirectOf(acceptExchange(exchangeId))).toBe('/login');
        expect(await redirectOf(completeExchange(exchangeId))).toBe('/login');
        expect(await redirectOf(cancelExchange(exchangeId))).toBe('/login');
    });
});

describe('Rechazar y cancelar', () => {
    it('rechazar una solicitud pendiente devuelve las horas a quien la pidió', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ hoursCost: 2 });
        actAs(provider);
        await cancelExchange(exchangeId);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.CANCELLED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE']);
        expect(await notificationsOf(requester.id, NotificationType.EXCHANGE_CANCELLED)).toBe(1);
        await expectLedgerBalanced();
    });

    it('quien lo pidió puede cancelar, también después de aceptado', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await cancelExchange(exchangeId);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.CANCELLED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await notificationsOf(provider.id, NotificationType.EXCHANGE_CANCELLED)).toBe(1);
        await expectLedgerBalanced();
    });

    it('no se puede cancelar dos veces ni lo puede cancelar otra persona', async () => {
        const { requester, exchangeId } = await setupExchange();
        const stranger = await createUser();
        actAs(stranger);
        await expect(cancelExchange(exchangeId)).rejects.toThrow('No se puede cancelar este intercambio.');

        actAs(requester);
        await cancelExchange(exchangeId);
        await expect(cancelExchange(exchangeId)).rejects.toThrow('No se puede cancelar este intercambio.');
        // Las horas se devuelven una sola vez
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE']);
        await expectLedgerBalanced();
    });

    it('un intercambio completado ya no se puede cancelar', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await completeExchange(exchangeId);
        await expect(cancelExchange(exchangeId)).rejects.toThrow('No se puede cancelar este intercambio.');
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
        await expectLedgerBalanced();
    });
});

describe('Completar y pagar', () => {
    it('paga las horas reservadas a quien prestó el servicio', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ hoursCost: 1.5, accept: true });
        actAs(requester);
        await completeExchange(exchangeId);
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.COMPLETED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3.5, heldHours: 0 });
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 6.5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
        expect(await notificationsOf(provider.id, NotificationType.EXCHANGE_COMPLETED)).toBe(1);
        await expectLedgerBalanced();
    });

    it('solo paga quien recibe el servicio, y una sola vez', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        actAs(provider);
        await expect(completeExchange(exchangeId)).rejects.toThrow('No se puede completar este intercambio.');

        actAs(requester);
        await completeExchange(exchangeId);
        await expect(completeExchange(exchangeId)).rejects.toThrow('No se puede completar este intercambio.');
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 6, heldHours: 0 });
        await expectLedgerBalanced();
    });

    it('una solicitud que aún no se ha aceptado no se puede pagar', async () => {
        const { provider, requester, exchangeId } = await setupExchange();
        actAs(requester);
        await expect(completeExchange(exchangeId)).rejects.toThrow('No se puede completar este intercambio.');
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.PENDING);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 4, heldHours: 1 });
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD']);
        await expectLedgerBalanced();
    });

    it('un intercambio cancelado no se puede pagar', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await cancelExchange(exchangeId);
        await expect(completeExchange(exchangeId)).rejects.toThrow('No se puede completar este intercambio.');
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        await expectLedgerBalanced();
    });
});

describe('Valoraciones', () => {
    it('cada parte valora una vez, después de completar, y se recalcula la media', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        const review = (rating: string) => {
            const fd = new FormData();
            fd.set('rating', rating);
            fd.set('comment', '  Muy bien  ');
            return submitReview(exchangeId, fd);
        };

        actAs(requester);
        await expect(review('5')).rejects.toThrow('No se puede valorar este intercambio.');

        await completeExchange(exchangeId);
        await review('5');
        await review('1'); // la segunda se ignora
        actAs(provider);
        await review('4');

        const reviews = await prisma.review.findMany({ where: { exchangeId }, orderBy: { rating: 'asc' } });
        expect(reviews.map((r) => [r.authorId, r.targetId, r.rating, r.comment])).toEqual([
            [provider.id, requester.id, 4, 'Muy bien'],
            [requester.id, provider.id, 5, 'Muy bien'],
        ]);
        expect(await prisma.user.findUniqueOrThrow({ where: { id: provider.id } })).toMatchObject({
            ratingAvg: 5,
            ratingCount: 1,
        });
        expect(await notificationsOf(provider.id, NotificationType.NEW_REVIEW)).toBe(1);
    });

    it('ignora notas fuera de 1 a 5', async () => {
        const { requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await completeExchange(exchangeId);
        for (const rating of ['0', '6', 'cinco']) {
            const fd = new FormData();
            fd.set('rating', rating);
            await submitReview(exchangeId, fd);
        }
        expect(await prisma.review.count()).toBe(0);
    });
});
