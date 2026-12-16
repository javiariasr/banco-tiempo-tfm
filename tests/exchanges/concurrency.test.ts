import { describe, expect, it } from 'vitest';
import { ExchangeStatus, NotificationType, ServiceModality } from '@prisma/client';
import { requestExchange } from '@/app/services/[id]/actions';
import { acceptExchange, cancelExchange, completeExchange } from '@/app/exchanges/actions';
import { confirmCheckinByToken, generateCheckin } from '@/app/exchanges/[id]/checkin-actions';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createService, createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced } from '../helpers/assertions';
import { exchangeOf, ledgerTypesOf, outcome, setupExchange } from '../helpers/exchanges';

/**
 * Dobles pulsaciones y peticiones cruzadas. Las acciones se lanzan a la vez
 * contra PostgreSQL de verdad (cada una en su propia conexión y transacción);
 * se repite varias veces para que coincidan en el tiempo de formas distintas.
 */
const ROUNDS = 5;

describe('Pulsaciones dobles y peticiones simultáneas', () => {
    it('dos «Aceptar» a la vez: se acepta una sola vez y se avisa una sola vez', async () => {
        for (let i = 0; i < ROUNDS; i++) {
            const { provider, requester, exchangeId } = await setupExchange();
            actAs(provider);
            const results = await Promise.all([outcome(acceptExchange(exchangeId)), outcome(acceptExchange(exchangeId))]);
            expect(results.filter((r) => r === 'ok')).toHaveLength(1);
            expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
            expect(
                await prisma.notification.count({
                    where: { userId: requester.id, type: NotificationType.EXCHANGE_ACCEPTED },
                })
            ).toBe(1);
        }
        await expectLedgerBalanced();
    });

    it('dos «Confirmar y pagar» a la vez: se paga una sola vez', async () => {
        for (let i = 0; i < ROUNDS; i++) {
            const { provider, requester, exchangeId } = await setupExchange({ hoursCost: 2, accept: true });
            actAs(requester);
            const results = await Promise.all([
                outcome(completeExchange(exchangeId)),
                outcome(completeExchange(exchangeId)),
                outcome(completeExchange(exchangeId)),
            ]);
            expect(results.filter((r) => r === 'ok')).toHaveLength(1);
            expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
            expect(await balanceOf(provider.id)).toEqual({ availableHours: 7, heldHours: 0 });
            expect(await balanceOf(requester.id)).toEqual({ availableHours: 3, heldHours: 0 });
        }
        await expectLedgerBalanced();
    });

    it('pagar y cancelar a la vez: gana uno y las horas no se mueven dos veces', async () => {
        for (let i = 0; i < ROUNDS * 2; i++) {
            const { provider, requester, exchangeId } = await setupExchange({ accept: true });
            // Cada acción toma su sesión al empezar: paga quien lo pidió y cancela quien lo presta
            actAs(requester);
            const pay = outcome(completeExchange(exchangeId));
            actAs(provider);
            const cancel = outcome(cancelExchange(exchangeId));
            const results = await Promise.all([pay, cancel]);
            expect(results.filter((r) => r === 'ok')).toHaveLength(1);

            const { status } = await exchangeOf(exchangeId);
            const types = await ledgerTypesOf(exchangeId);
            if (status === ExchangeStatus.COMPLETED) {
                expect(types).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
                expect(await balanceOf(requester.id)).toEqual({ availableHours: 4, heldHours: 0 });
            } else {
                expect(status).toBe(ExchangeStatus.CANCELLED);
                expect(types).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE']);
                expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
            }
        }
        await expectLedgerBalanced();
    });

    it('dos solicitudes a la vez con saldo para una sola: el saldo nunca queda negativo', async () => {
        for (let i = 0; i < ROUNDS; i++) {
            const provider = await createUser();
            const requester = await createUser({ hours: 1 });
            const a = await createService(provider, { hoursCost: 1 });
            const b = await createService(provider, { hoursCost: 1 });
            actAs(requester);
            const results = await Promise.all([outcome(requestExchange(a.id)), outcome(requestExchange(b.id))]);
            expect(results.filter((r) => r.startsWith('redirect:/exchanges/'))).toHaveLength(1);
            expect(results).toContain('error:Saldo insuficiente para solicitar este servicio.');
            expect(await balanceOf(requester.id)).toEqual({ availableHours: 0, heldHours: 1 });
            expect(await prisma.exchange.count({ where: { requesterId: requester.id } })).toBe(1);
        }
        await expectLedgerBalanced();
    });

    it('escanear el QR y pulsar «Confirmar y pagar» a la vez: se paga una sola vez', async () => {
        for (let i = 0; i < ROUNDS; i++) {
            const { provider, requester, exchangeId } = await setupExchange({
                modality: ServiceModality.IN_PERSON,
                accept: true,
            });
            actAs(provider);
            const qr = await generateCheckin(exchangeId);
            if (qr.status !== 'ready') throw new Error('No se generó el QR');
            const token = new URL(qr.url).searchParams.get('token')!;

            actAs(requester);
            await Promise.all([outcome(confirmCheckinByToken(exchangeId, token)), outcome(completeExchange(exchangeId))]);
            expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
            expect(await balanceOf(provider.id)).toEqual({ availableHours: 6, heldHours: 0 });
            expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.COMPLETED);
        }
        await expectLedgerBalanced();
    });
});
