/**
 * Corrección contable del script inicial (Hito 6, auditoría del libro mayor).
 *
 * El primer `prisma/seed.ts` (24/11/2026) se escribió antes de que existieran
 * las horas reservadas: anotó el pago (EXPENSE) del intercambio de Ana García
 * sin el asiento de reserva (ESCROW_HOLD) que lo precede en la aplicación. Su
 * saldo guardado es correcto (2 h − 1 h = 1 h), pero la auditoría del libro
 * mayor, que reconstruye el saldo desde los asientos, la marcaba como
 * discrepancia. Es el único caso entre todos los pagos.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA el asiento que falta. No borra ni modifica nada: ni saldos
 *   (que ya son correctos) ni el resto de asientos.
 * - Idempotente: si el intercambio ya tiene su ESCROW_HOLD, no hace nada.
 *
 * Uso:  npx tsx prisma/fix-ledger-seed-inicial.ts
 *       DRY_RUN=1 npx tsx prisma/fix-ledger-seed-inicial.ts
 */
import { PrismaClient, TransactionType } from '@prisma/client';

const prisma = new PrismaClient();
const EXCHANGE_ID = '394702ac-c2ed-4cd9-b393-468f958d0846';
const USER_EMAIL = 'ana.garcia@uni.es';

async function main() {
    const user = await prisma.user.findUnique({ where: { email: USER_EMAIL }, select: { id: true } });
    const expense = user
        ? await prisma.transaction.findFirst({
              where: { userId: user.id, exchangeId: EXCHANGE_ID, type: TransactionType.EXPENSE },
          })
        : null;
    if (!user || !expense) {
        console.log('No se encuentra el pago del script inicial: nada que corregir.');
        return;
    }

    const hold = await prisma.transaction.count({
        where: { userId: user.id, exchangeId: EXCHANGE_ID, type: TransactionType.ESCROW_HOLD },
    });
    if (hold > 0) {
        console.log('El intercambio ya tiene su asiento de reserva: nada que corregir.');
        return;
    }

    if (process.env.DRY_RUN) {
        console.log(`[DRY_RUN] Se insertaría ESCROW_HOLD de ${expense.amount} h en ${EXCHANGE_ID}.`);
        return;
    }

    await prisma.transaction.create({
        data: {
            userId: user.id,
            exchangeId: EXCHANGE_ID,
            type: TransactionType.ESCROW_HOLD,
            amount: expense.amount,
            description:
                'Asiento de corrección: reserva no registrada por el script inicial (24/11/2026)',
            // Justo antes del pago, como en el flujo de la aplicación
            createdAt: new Date(expense.createdAt.getTime() - 1000),
        },
    });
    console.log(`Insertado ESCROW_HOLD de ${expense.amount} h en el intercambio ${EXCHANGE_ID}.`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
