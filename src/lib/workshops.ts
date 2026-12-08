import { TransactionType } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export * from '@/lib/workshop-rules';

/** Saldo del Fondo Comunitario: suma de sus asientos (no pertenecen a ningún usuario). */
export async function getCommunityFundBalance(): Promise<number> {
    const result = await prisma.transaction.aggregate({
        where: { type: TransactionType.COMMUNITY_RESERVE },
        _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
}
