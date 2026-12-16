import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ExchangeStatus, TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requestExchange } from '@/app/services/[id]/actions';
import { assertTestDatabaseUrl, TEST_DATABASE_URL } from './helpers/test-database';
import { createService, createUser } from './helpers/factories';
import { actAs } from './helpers/session';
import { balanceOf, expectLedgerBalanced, redirectOf } from './helpers/assertions';

/**
 * Comprueba la propia preparación de las pruebas (bloque 9.1): la protección de
 * la base de datos, la sesión simulada y la comprobación del libro mayor.
 */
describe('variables de entorno', () => {
    it('ningún valor real de .env llega a las pruebas', async () => {
        // Prisma carga .env al conectar; se fuerza para comprobarlo después
        await prisma.$queryRaw`SELECT 1`;
        if (!existsSync('.env')) return;
        const entries = readFileSync('.env', 'utf8')
            .split('\n')
            .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/))
            .filter((m): m is RegExpMatchArray => Boolean(m && m[2]));
        expect(entries.length).toBeGreaterThan(0);
        for (const [, key, value] of entries) {
            // Solo se informa del nombre, nunca del valor
            expect(process.env[key] === value, `${key} tiene el valor de .env`).toBe(false);
        }
    });
});

describe('protección de la base de datos', () => {
    it('acepta solo la base local de pruebas', () => {
        expect(() => assertTestDatabaseUrl(TEST_DATABASE_URL)).not.toThrow();
        expect(() => assertTestDatabaseUrl('postgresql://u:p@localhost:54329/chronoshare_test')).not.toThrow();
    });

    it.each([
        ['Supabase', 'postgresql://postgres.abc:clave@aws-0-eu-west-3.pooler.supabase.com:6543/postgres'],
        ['otro puerto local', 'postgresql://postgres:p@127.0.0.1:5432/chronoshare_test'],
        ['otra base local', 'postgresql://postgres:p@127.0.0.1:54329/postgres'],
        ['vacía', undefined],
        ['no válida', 'no es una url'],
    ])('rechaza %s', (_, url) => {
        expect(() => assertTestDatabaseUrl(url)).toThrow(/Pruebas detenidas/);
    });

    it('Prisma está conectado a la base de pruebas, que empieza vacía', async () => {
        const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
        expect(db).toBe('chronoshare_test');
        expect(await prisma.user.count()).toBe(0);
    });
});

describe('comprobación del libro mayor', () => {
    it('cuadra con cuentas recién creadas', async () => {
        await createUser();
        await createUser({ hours: 2.5 });
        await expectLedgerBalanced();
    });

    it('detecta un saldo cambiado sin su asiento', async () => {
        const user = await createUser();
        await prisma.user.update({ where: { id: user.id }, data: { availableHours: { increment: 1 } } });
        await expect(expectLedgerBalanced()).rejects.toThrow(/saldos que no coinciden/);
    });
});

describe('sesión simulada en una acción real', () => {
    it('sin sesión, solicitar un servicio lleva al acceso', async () => {
        const provider = await createUser();
        const service = await createService(provider);
        expect(await redirectOf(requestExchange(service.id))).toBe('/login');
        expect(await prisma.exchange.count()).toBe(0);
    });

    it('con sesión, solicitar reserva las horas y crea el intercambio', async () => {
        const provider = await createUser();
        const requester = await createUser({ hours: 5 });
        const service = await createService(provider, { hoursCost: 1.5 });

        actAs(requester);
        const to = await redirectOf(requestExchange(service.id));

        const exchange = await prisma.exchange.findFirstOrThrow();
        expect(to).toBe(`/exchanges/${exchange.id}`);
        expect(exchange.status).toBe(ExchangeStatus.PENDING);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3.5, heldHours: 1.5 });
        expect(await prisma.transaction.count({ where: { type: TransactionType.ESCROW_HOLD } })).toBe(1);
        expect(await prisma.notification.count({ where: { userId: provider.id } })).toBe(1);
        await expectLedgerBalanced();
    });
});
