/**
 * Datos de demostración de las transferencias entre compañeros (Hito 7.6).
 *
 * Añade dos transferencias de Pablo Ortega (usuario demo con saldo de sobra):
 * 1. A Irene Molina, para que se vea en el historial de dos usuarios demo.
 * 2. A la cuenta de evaluación (admin@gmail.com), para que al entrar con ella
 *    se vea una transferencia «recibida» en el historial y en la campana.
 *
 * Las dos van fechadas hace 2 días, así que no cuentan para el límite de
 * 3 h cada 24 horas: con la cuenta de evaluación se puede probar a enviar
 * horas desde el perfil de cualquier usuario (ya tiene intercambios completados).
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra nada. Los saldos se ajustan de forma relativa con
 *   exactamente los asientos que se insertan, los mismos que genera la
 *   aplicación: se mantiene «emitidas = en circulación + reservadas + fondo».
 * - Idempotente: si ya existe una transferencia con el mismo motivo y las
 *   mismas personas, no la repite.
 * - Atómico: todo va en una única transacción.
 *
 * Uso:  npm run seed:demo-transferencias
 */
import { NotificationType, PrismaClient, TransactionType } from '@prisma/client';

const prisma = new PrismaClient();
const DAY_MS = 24 * 60 * 60 * 1000;

const TRANSFERS = [
    {
        from: 'pablo.ortega@demo.chronoshare.es',
        to: 'irene.molina@demo.chronoshare.es',
        amount: 1.5,
        reason: 'Gracias por regarme las plantas durante el puente',
    },
    {
        from: 'pablo.ortega@demo.chronoshare.es',
        to: 'admin@gmail.com',
        amount: 1,
        reason: 'Por echarme una mano con la mudanza del piso',
    },
];

function formatHours(hours: number) {
    return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(hours)} h`;
}

async function main() {
    const createdAt = new Date(Date.now() - 2 * DAY_MS);

    await prisma.$transaction(async (tx) => {
        for (const t of TRANSFERS) {
            const [sender, recipient] = await Promise.all([
                tx.user.findUnique({ where: { email: t.from }, select: { id: true, name: true, availableHours: true, isAnonymized: true } }),
                tx.user.findUnique({ where: { email: t.to }, select: { id: true, name: true, isAnonymized: true } }),
            ]);
            if (!sender || !recipient) throw new Error(`Falta ${!sender ? t.from : t.to}. Ejecuta antes npm run seed:demo.`);
            if (sender.isAnonymized || recipient.isAnonymized) throw new Error('Una de las cuentas está borrada.');

            const existing = await tx.transaction.findFirst({
                where: { userId: sender.id, counterpartId: recipient.id, type: TransactionType.PEER_TRANSFER_OUT, description: t.reason },
                select: { id: true },
            });
            if (existing) {
                console.log(`= Ya existía: ${sender.name} → ${recipient.name} (${formatHours(t.amount)})`);
                continue;
            }

            const debited = await tx.user.updateMany({
                where: { id: sender.id, availableHours: { gte: t.amount } },
                data: { availableHours: { decrement: t.amount } },
            });
            if (debited.count !== 1) throw new Error(`${sender.name} no tiene ${formatHours(t.amount)} disponibles.`);
            await tx.user.update({ where: { id: recipient.id }, data: { availableHours: { increment: t.amount } } });

            await tx.transaction.create({
                data: { userId: sender.id, counterpartId: recipient.id, type: TransactionType.PEER_TRANSFER_OUT, amount: t.amount, description: t.reason, createdAt },
            });
            await tx.transaction.create({
                data: { userId: recipient.id, counterpartId: sender.id, type: TransactionType.PEER_TRANSFER_IN, amount: t.amount, description: t.reason, createdAt },
            });
            await tx.notification.create({
                data: {
                    userId: recipient.id,
                    type: NotificationType.HOURS_RECEIVED,
                    title: `${sender.name} te ha transferido ${formatHours(t.amount)}`,
                    body: `Motivo: «${t.reason}». Ya están en tu saldo disponible.`,
                    link: `/users/${sender.id}`,
                    createdAt,
                },
            });
            console.log(`+ ${sender.name} → ${recipient.name}: ${formatHours(t.amount)}`);
        }
    });
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
