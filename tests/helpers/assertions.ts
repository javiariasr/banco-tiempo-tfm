import { expect } from 'vitest';
import { auditLedger } from '@/lib/ledger-audit';
import { prisma } from '@/lib/prisma';

/**
 * Regla de oro (la misma que /admin/audit): el saldo guardado de cada persona
 * coincide con sus asientos, y las horas emitidas son las que circulan más las
 * reservadas más las del Fondo Comunitario.
 */
export async function expectLedgerBalanced(): Promise<void> {
    const audit = await auditLedger();
    expect(audit.discrepancies, 'saldos que no coinciden con sus asientos').toEqual([]);
    expect(audit.global.balanced, `masa de horas: ${JSON.stringify(audit.global)}`).toBe(true);
}

/** Saldo actual de una persona */
export async function balanceOf(userId: string) {
    return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { availableHours: true, heldHours: true } });
}

/**
 * Las acciones de servidor terminan con redirect(), que lanza un error especial
 * de Next.js. Devuelve la dirección a la que se ha redirigido.
 */
export async function redirectOf(action: Promise<unknown>): Promise<string> {
    try {
        await action;
    } catch (error) {
        const digest = (error as { digest?: unknown })?.digest;
        if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT')) return digest.split(';')[2];
        throw error;
    }
    throw new Error('La acción terminó sin redirigir.');
}
