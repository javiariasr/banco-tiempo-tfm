/**
 * Datos de demostración de «Disponible hoy» (Hito 7.3).
 *
 * Marca como disponibles hoy a 4 usuarios demo con servicios activos, con la
 * misma regla que la aplicación: hasta las 23:59 (hora de Madrid) o 6 horas,
 * lo que llegue antes. Como caduca ese mismo día, hay que volver a ejecutarlo
 * antes de cada demo. La cuenta de evaluación (admin@gmail.com) no se toca,
 * para poder probar el interruptor de /profile.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - No borra nada ni toca horas ni asientos: solo cambia el campo
 *   `availableTodayUntil` de esos 4 usuarios demo.
 *
 * Uso:  npm run seed:demo-disponible-hoy
 */
import { PrismaClient, ServiceStatus } from '@prisma/client';
import { computeAvailableTodayUntil, formatAvailableUntil } from '../src/lib/available-today';

const prisma = new PrismaClient();
const HOW_MANY = 4;

async function main() {
    const users = await prisma.user.findMany({
        where: {
            email: { endsWith: '@demo.chronoshare.es' },
            isAnonymized: false,
            servicesOffered: { some: { status: ServiceStatus.ACTIVE } },
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
        take: HOW_MANY,
    });
    if (users.length === 0) throw new Error('No hay usuarios demo con servicios activos. Ejecuta antes npm run seed:demo.');

    const until = computeAvailableTodayUntil();
    await prisma.user.updateMany({
        where: { id: { in: users.map((u) => u.id) } },
        data: { availableTodayUntil: until },
    });
    for (const u of users) console.log(`+ ${u.name}: disponible hoy hasta las ${formatAvailableUntil(until)}`);
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
