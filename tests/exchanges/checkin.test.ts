import { describe, expect, it } from 'vitest';
import { ExchangeStatus, ServiceModality } from '@prisma/client';
import {
    confirmCheckinByCode,
    confirmCheckinByToken,
    generateCheckin,
    type CheckinQrState,
} from '@/app/exchanges/[id]/checkin-actions';
import { hashSecret } from '@/lib/checkin';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { exchangeOf, ledgerTypesOf, setupExchange } from '../helpers/exchanges';

type Ready = Extract<CheckinQrState, { status: 'ready' }>;

async function inPersonExchange() {
    const data = await setupExchange({ modality: ServiceModality.IN_PERSON, accept: true, hoursCost: 2 });
    actAs(data.provider);
    const qr = (await generateCheckin(data.exchangeId)) as Ready;
    expect(qr.status).toBe('ready');
    const token = new URL(qr.url).searchParams.get('token')!;
    actAs(data.requester);
    return { ...data, qr, token };
}

function codeForm(code: string) {
    const fd = new FormData();
    fd.set('code', code);
    return fd;
}

const checkinError = (target: string) => decodeURIComponent(target.split('?error=')[1] ?? '');

describe('Generar el QR de cierre', () => {
    it('lo genera quien presta el servicio y solo se guardan los hashes', async () => {
        const { exchangeId, qr, token } = await inPersonExchange();
        expect(qr.code).toMatch(/^[A-Z2-9]{6}$/);
        expect(qr.url).toBe(`http://localhost:3000/exchanges/${exchangeId}/checkin?token=${token}`);
        expect(qr.qrSvg.startsWith('<svg')).toBe(true);

        const ex = await exchangeOf(exchangeId);
        expect(ex.checkinCodeHash).toBe(hashSecret(qr.code));
        expect(ex.checkinTokenHash).toBe(hashSecret(token));
        expect(JSON.stringify(ex)).not.toContain(qr.code);
        expect(ex.checkinExpiresAt!.getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
        expect(ex.checkinAttempts).toBe(0);
    });

    it('no lo puede generar quien recibe el servicio', async () => {
        const { requester, exchangeId } = await setupExchange({ modality: ServiceModality.IN_PERSON, accept: true });
        actAs(requester);
        expect(await generateCheckin(exchangeId)).toEqual({
            status: 'error',
            message: 'Solo quien presta el servicio puede mostrar el código de cierre.',
        });
    });

    it('no vale para sesiones online ni para solicitudes sin aceptar', async () => {
        const online = await setupExchange({ accept: true });
        const pending = await setupExchange({ modality: ServiceModality.IN_PERSON });
        for (const { provider, exchangeId } of [online, pending]) {
            actAs(provider);
            expect(await generateCheckin(exchangeId)).toEqual({
                status: 'error',
                message: 'El cierre con QR es para sesiones presenciales ya aceptadas.',
            });
        }
    });
});

describe('Confirmar con el código corto', () => {
    it('acepta el código tecleado en minúsculas o con guion, paga y deja constancia', async () => {
        const { provider, requester, exchangeId, qr } = await inPersonExchange();
        const typed = `${qr.code.slice(0, 3).toLowerCase()}-${qr.code.slice(3)}`;
        expect(await redirectOf(confirmCheckinByCode(exchangeId, {}, codeForm(typed)))).toBe(
            `/exchanges/${exchangeId}?checkin=ok`
        );

        const ex = await exchangeOf(exchangeId);
        expect(ex.status).toBe(ExchangeStatus.COMPLETED);
        expect(ex.inPersonVerifiedAt).not.toBeNull();
        expect([ex.checkinTokenHash, ex.checkinCodeHash, ex.checkinExpiresAt]).toEqual([null, null, null]);
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 7, heldHours: 0 });
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
        await expectLedgerBalanced();
    });

    it('cuenta los intentos fallidos y bloquea al quinto, aunque luego llegue el bueno', async () => {
        const { exchangeId, qr } = await inPersonExchange();
        const messages: (string | undefined)[] = [];
        for (let i = 0; i < 5; i++) {
            messages.push((await confirmCheckinByCode(exchangeId, {}, codeForm('ZZZZZZ'))).error);
        }
        expect(messages).toEqual([
            'Código incorrecto. Te quedan 4 intentos.',
            'Código incorrecto. Te quedan 3 intentos.',
            'Código incorrecto. Te quedan 2 intentos.',
            'Código incorrecto. Te queda 1 intento.',
            'Código incorrecto. Ya no quedan intentos: pide que generen un código nuevo.',
        ]);
        expect(await confirmCheckinByCode(exchangeId, {}, codeForm(qr.code))).toEqual({
            error: 'Demasiados intentos fallidos. Pide que generen un código nuevo.',
        });
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
        await expectLedgerBalanced();
    });

    it('generar un código nuevo invalida el anterior y reinicia los intentos', async () => {
        const { provider, requester, exchangeId, qr } = await inPersonExchange();
        await confirmCheckinByCode(exchangeId, {}, codeForm('ZZZZZZ'));
        actAs(provider);
        const second = (await generateCheckin(exchangeId)) as Ready;
        expect((await exchangeOf(exchangeId)).checkinAttempts).toBe(0);

        actAs(requester);
        if (second.code !== qr.code) {
            expect((await confirmCheckinByCode(exchangeId, {}, codeForm(qr.code))).error).toBe(
                'Código incorrecto. Te quedan 4 intentos.'
            );
        }
        expect(await redirectOf(confirmCheckinByCode(exchangeId, {}, codeForm(second.code)))).toBe(
            `/exchanges/${exchangeId}?checkin=ok`
        );
    });

    it('caduca a los 15 minutos', async () => {
        const { exchangeId, qr } = await inPersonExchange();
        await prisma.exchange.update({ where: { id: exchangeId }, data: { checkinExpiresAt: new Date(Date.now() - 1000) } });
        expect(await confirmCheckinByCode(exchangeId, {}, codeForm(qr.code))).toEqual({
            error: 'El código ha caducado. Pide que generen uno nuevo.',
        });
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
    });

    it('solo lo confirma quien recibe el servicio', async () => {
        const { provider, exchangeId, qr } = await inPersonExchange();
        actAs(provider);
        expect(await confirmCheckinByCode(exchangeId, {}, codeForm(qr.code))).toEqual({
            error: 'Este código lo confirma la persona que recibe el servicio, desde su cuenta.',
        });
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
    });

    it('pide escribir el código si llega vacío', async () => {
        const { exchangeId } = await inPersonExchange();
        expect(await confirmCheckinByCode(exchangeId, {}, codeForm(' - '))).toEqual({
            error: 'Escribe el código que te muestran.',
        });
        expect((await exchangeOf(exchangeId)).checkinAttempts).toBe(0);
    });
});

describe('Confirmar con el enlace del QR', () => {
    it('paga con el token correcto y el enlace no sirve una segunda vez', async () => {
        const { provider, exchangeId, token } = await inPersonExchange();
        expect(await redirectOf(confirmCheckinByToken(exchangeId, token))).toBe(`/exchanges/${exchangeId}?checkin=ok`);
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 7, heldHours: 0 });

        const again = await redirectOf(confirmCheckinByToken(exchangeId, token));
        expect(checkinError(again)).toBe('Este intercambio ya no está pendiente de confirmar.');
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 7, heldHours: 0 });
        await expectLedgerBalanced();
    });

    it('rechaza un token falso sin pagar', async () => {
        const { exchangeId } = await inPersonExchange();
        const target = await redirectOf(confirmCheckinByToken(exchangeId, 'f'.repeat(40)));
        expect(target.startsWith(`/exchanges/${exchangeId}/checkin?error=`)).toBe(true);
        expect(checkinError(target)).toBe('Este QR no es válido o ya se ha usado.');
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
    });

    it('quien escanea el QR sin ser la otra parte no puede pagar', async () => {
        const { provider, exchangeId, token } = await inPersonExchange();
        actAs(provider);
        const target = await redirectOf(confirmCheckinByToken(exchangeId, token));
        expect(checkinError(target)).toBe('Este código lo confirma la persona que recibe el servicio, desde su cuenta.');
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.ACCEPTED);
    });
});
