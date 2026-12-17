import { TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Auditoría del libro mayor (solo lectura).
 *
 * Reconstruye el saldo de cada usuario sumando sus asientos de `Transaction` y lo
 * compara con el saldo guardado en `User`. Convención de los asientos (todos con
 * importe positivo):
 *
 *   disponible = WELCOME_BONUS − ESCROW_HOLD + ESCROW_RELEASE + INCOME
 *                + PEER_TRANSFER_IN − PEER_TRANSFER_OUT   (transferencias, Hito 7.6)
 *   retenido   = ESCROW_HOLD − ESCROW_RELEASE − EXPENSE
 *
 * Los asientos COMMUNITY_RESERVE no tienen usuario: son el saldo del Fondo
 * Comunitario y entran solo en la comprobación global.
 *
 * Nunca corrige nada: solo informa. Cualquier ajuste lo decide un administrador.
 */

const TOLERANCE = 0.001; // margen por aritmética en coma flotante

export interface LedgerDiscrepancy {
    userId: string;
    name: string;
    email: string;
    storedAvailable: number;
    storedHeld: number;
    ledgerAvailable: number;
    ledgerHeld: number;
    diffAvailable: number;
    diffHeld: number;
    transactionCount: number;
}

export interface LedgerAuditResult {
    checkedUsers: number;
    totalTransactions: number;
    discrepancies: LedgerDiscrepancy[];
    global: {
        emitted: number;
        circulating: number;
        held: number;
        fund: number;
        balanced: boolean;
    };
}

export async function auditLedger(): Promise<LedgerAuditResult> {
    const [users, sums] = await Promise.all([
        prisma.user.findMany({
            select: { id: true, name: true, email: true, availableHours: true, heldHours: true },
            orderBy: { name: 'asc' },
        }),
        prisma.transaction.groupBy({
            by: ['userId', 'type'],
            _sum: { amount: true },
            _count: { _all: true },
        }),
    ]);

    const perUser = new Map<string, { byType: Partial<Record<TransactionType, number>>; count: number }>();
    let fund = 0;
    for (const row of sums) {
        if (row.userId === null) {
            // Asientos del Fondo Comunitario
            if (row.type === TransactionType.COMMUNITY_RESERVE) fund += row._sum.amount ?? 0;
            continue;
        }
        const entry = perUser.get(row.userId) ?? { byType: {}, count: 0 };
        entry.byType[row.type] = row._sum.amount ?? 0;
        entry.count += row._count._all;
        perUser.set(row.userId, entry);
    }

    let emitted = 0;
    let circulating = 0;
    let held = 0;
    let totalTransactions = 0;
    const discrepancies: LedgerDiscrepancy[] = [];

    for (const user of users) {
        const entry = perUser.get(user.id) ?? { byType: {}, count: 0 };
        const t = (type: TransactionType) => entry.byType[type] ?? 0;

        const ledgerAvailable =
            t(TransactionType.WELCOME_BONUS) -
            t(TransactionType.ESCROW_HOLD) +
            t(TransactionType.ESCROW_RELEASE) +
            t(TransactionType.INCOME) +
            t(TransactionType.PEER_TRANSFER_IN) -
            t(TransactionType.PEER_TRANSFER_OUT);
        const ledgerHeld =
            t(TransactionType.ESCROW_HOLD) -
            t(TransactionType.ESCROW_RELEASE) -
            t(TransactionType.EXPENSE);

        emitted += t(TransactionType.WELCOME_BONUS);
        circulating += user.availableHours;
        held += user.heldHours;
        totalTransactions += entry.count;

        const diffAvailable = user.availableHours - ledgerAvailable;
        const diffHeld = user.heldHours - ledgerHeld;
        if (Math.abs(diffAvailable) > TOLERANCE || Math.abs(diffHeld) > TOLERANCE) {
            discrepancies.push({
                userId: user.id,
                name: user.name,
                email: user.email,
                storedAvailable: user.availableHours,
                storedHeld: user.heldHours,
                ledgerAvailable,
                ledgerHeld,
                diffAvailable,
                diffHeld,
                transactionCount: entry.count,
            });
        }
    }

    return {
        checkedUsers: users.length,
        totalTransactions,
        discrepancies,
        global: {
            emitted,
            circulating,
            held,
            fund,
            balanced: Math.abs(emitted - (circulating + held + fund)) < TOLERANCE,
        },
    };
}
