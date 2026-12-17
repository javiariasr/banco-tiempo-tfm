/**
 * Actividad de demostración para la cuenta de evaluación admin@gmail.com (Hito 4).
 *
 * Sirve para que quien evalúe (y la revisión móvil) pueda ver con datos reales
 * todas las pantallas con sesión: sala de intercambio con chat, solicitud recibida,
 * valoración pendiente, reserva de taller, edición de un servicio propio y una
 * disputa abierta que resolver desde la consola de moderación.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra nada. Los saldos se ajustan de forma relativa
 *   (increment/decrement) con exactamente los asientos que se insertan.
 * - Idempotente: si el admin ya tiene el servicio demo, no hace nada.
 * - Atómico: todo en una única transacción.
 * - Contabilidad coherente: mismos asientos que la aplicación, así que se
 *   mantiene «emitidas = en circulación + retenidas + fondo».
 *
 * Necesita los usuarios y talleres demo (`npm run seed:demo` y `npm run seed:demo-workshops`).
 *
 * Uso:  npm run seed:demo-admin
 *       DRY_RUN=1 npm run seed:demo-admin   (lo calcula todo y deshace la transacción)
 */
import {
    ExchangeStatus,
    NotificationType,
    Prisma,
    PrismaClient,
    ServiceModality,
    ServiceStatus,
    TransactionType,
    WorkshopStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

/** Fuerza el rollback de la transacción en una prueba en seco. */
class DryRun extends Error {}

const ADMIN_EMAIL = 'admin@gmail.com';
const DEMO_DOMAIN = 'demo.chronoshare.es';
const ADMIN_SERVICE_TITLE = 'Organización y técnicas de estudio para el primer curso';
const WORKSHOP_TITLE = 'Excel para el TFG: tablas dinámicas y gráficos';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY_MS - hours * HOUR_MS);

async function main() {
    const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL }, select: { id: true } });
    if (!admin) {
        throw new Error(`No existe el usuario ${ADMIN_EMAIL}.`);
    }
    const already = await prisma.service.count({ where: { providerId: admin.id, title: ADMIN_SERVICE_TITLE } });
    if (already > 0) {
        console.log('ℹ️  El admin ya tiene su actividad de demostración. No se inserta nada.');
        return;
    }

    const summary = await prisma.$transaction(
        async (tx) => {
            const adminUser = await tx.user.findUniqueOrThrow({
                where: { id: admin.id },
                select: { id: true, name: true, availableHours: true },
            });
            const demoUsers = await tx.user.findMany({
                where: { email: { endsWith: `@${DEMO_DOMAIN}` } },
                select: { id: true, name: true, availableHours: true },
                orderBy: { email: 'asc' },
            });
            if (demoUsers.length < 12) {
                throw new Error('Faltan usuarios demo: ejecuta antes `npm run seed:demo`.');
            }

            // Saldos en memoria para no dejar a nadie en negativo
            const available = new Map([...demoUsers, adminUser].map((u) => [u.id, u.availableHours]));
            const delta = new Map<string, { available: number; held: number }>();
            const move = (id: string, a: number, h: number) => {
                const d = delta.get(id) ?? { available: 0, held: 0 };
                d.available += a;
                d.held += h;
                delta.set(id, d);
                available.set(id, (available.get(id) ?? 0) + a);
            };
            const used = new Set<string>();
            const pickPayer = (hours: number, exclude: string[] = []) => {
                const u = demoUsers.find(
                    (x) => !used.has(x.id) && !exclude.includes(x.id) && (available.get(x.id) ?? 0) >= hours
                );
                if (!u) throw new Error(`No hay usuarios demo con ${hours} h disponibles.`);
                used.add(u.id);
                return u;
            };

            const ledger: Prisma.TransactionCreateManyInput[] = [];
            const counts = { exchanges: 0, messages: 0, reviews: 0, notifications: 0 };

            // 1. Servicio propio del admin (para ver su ficha y la edición)
            const adminService = await tx.service.create({
                data: {
                    title: ADMIN_SERVICE_TITLE,
                    description:
                        'Te ayudo a organizar el cuatrimestre: calendario de entregas, técnica Pomodoro, apuntes eficaces y cómo preparar los primeros parciales sin agobios.',
                    category: 'Académico',
                    hoursCost: 1,
                    modality: ServiceModality.ONLINE,
                    status: ServiceStatus.ACTIVE,
                    providerId: adminUser.id,
                    createdAt: ago(20),
                    updatedAt: ago(20),
                },
            });

            // 2. Solicitud RECIBIDA y pendiente (el admin puede aceptarla o rechazarla)
            const requesterA = pickPayer(1);
            const exA = await tx.exchange.create({
                data: {
                    serviceId: adminService.id,
                    requesterId: requesterA.id,
                    providerId: adminUser.id,
                    hoursAmount: 1,
                    status: ExchangeStatus.PENDING,
                    createdAt: ago(0, 5),
                    updatedAt: ago(0, 5),
                },
            });
            ledger.push({
                userId: requesterA.id,
                exchangeId: exA.id,
                type: TransactionType.ESCROW_HOLD,
                amount: 1,
                description: `Retención Escrow por solicitud: ${ADMIN_SERVICE_TITLE}`,
                createdAt: ago(0, 5),
            });
            move(requesterA.id, -1, 1);
            counts.exchanges++;

            // 3. Intercambio COMPLETADO con el servicio del admin: reseña recibida y
            //    valoración pendiente por parte del admin
            const requesterC = pickPayer(1);
            const exC = await tx.exchange.create({
                data: {
                    serviceId: adminService.id,
                    requesterId: requesterC.id,
                    providerId: adminUser.id,
                    hoursAmount: 1,
                    status: ExchangeStatus.COMPLETED,
                    scheduledAt: ago(10),
                    createdAt: ago(13),
                    updatedAt: ago(9),
                },
            });
            ledger.push(
                {
                    userId: requesterC.id,
                    exchangeId: exC.id,
                    type: TransactionType.ESCROW_HOLD,
                    amount: 1,
                    description: `Retención Escrow por solicitud: ${ADMIN_SERVICE_TITLE}`,
                    createdAt: ago(13),
                },
                {
                    userId: requesterC.id,
                    exchangeId: exC.id,
                    type: TransactionType.EXPENSE,
                    amount: 1,
                    description: `Pago por servicio: ${ADMIN_SERVICE_TITLE}`,
                    createdAt: ago(9),
                },
                {
                    userId: adminUser.id,
                    exchangeId: exC.id,
                    type: TransactionType.INCOME,
                    amount: 1,
                    description: `Ingreso por servicio: ${ADMIN_SERVICE_TITLE}`,
                    createdAt: ago(9),
                }
            );
            move(requesterC.id, -1, 0); // retención y pago: sale de disponible, retenido neto 0
            move(adminUser.id, 1, 0);
            await tx.review.create({
                data: {
                    exchangeId: exC.id,
                    authorId: requesterC.id,
                    targetId: adminUser.id,
                    rating: 5,
                    comment: 'Me ayudó muchísimo a organizarme el cuatrimestre. ¡Gracias!',
                    createdAt: ago(9),
                },
            });
            counts.exchanges++;
            counts.reviews++;

            // 4. Intercambio ACEPTADO que el admin ha pedido, con fecha y chat
            const service = await tx.service.findFirst({
                where: {
                    status: ServiceStatus.ACTIVE,
                    hoursCost: 1,
                    provider: { email: { endsWith: `@${DEMO_DOMAIN}` } },
                    title: { contains: 'inglés', mode: 'insensitive' },
                },
                select: { id: true, title: true, providerId: true },
            });
            if (!service) throw new Error('No se encuentra un servicio demo de 1 h para el intercambio aceptado.');
            if ((available.get(adminUser.id) ?? 0) < 1 + 2) {
                throw new Error('El admin no tiene saldo suficiente para el intercambio y la reserva.');
            }
            const exB = await tx.exchange.create({
                data: {
                    serviceId: service.id,
                    requesterId: adminUser.id,
                    providerId: service.providerId,
                    hoursAmount: 1,
                    status: ExchangeStatus.ACCEPTED,
                    scheduledAt: new Date(Date.now() + 2 * DAY_MS + 3 * HOUR_MS),
                    createdAt: ago(3),
                    updatedAt: ago(2),
                },
            });
            ledger.push({
                userId: adminUser.id,
                exchangeId: exB.id,
                type: TransactionType.ESCROW_HOLD,
                amount: 1,
                description: `Retención Escrow por solicitud: ${service.title}`,
                createdAt: ago(3),
            });
            move(adminUser.id, -1, 1);
            const providerB = demoUsers.find((u) => u.id === service.providerId)!;
            const chat: [string, string, Date][] = [
                [adminUser.id, '¡Hola! Me gustaría practicar para una entrevista en inglés la semana que viene.', ago(3)],
                [providerB.id, 'Perfecto, ¿te viene bien el jueves por la tarde? Podemos hacer un simulacro completo.', ago(2, 20)],
                [adminUser.id, 'Genial, el jueves me va bien. Te paso la oferta del puesto para preparar preguntas.', ago(2, 19)],
                [providerB.id, 'Fijo la fecha en la agenda. ¡Nos vemos!', ago(2, 18)],
            ];
            for (const [senderId, content, createdAt] of chat) {
                await tx.message.create({ data: { exchangeId: exB.id, senderId, content, createdAt } });
                counts.messages++;
            }
            counts.exchanges++;

            // 5. Reserva del admin en un taller próximo
            const workshop = await tx.workshop.findFirst({
                where: { title: WORKSHOP_TITLE, status: WorkshopStatus.OPEN, scheduledAt: { gt: new Date() } },
                select: { id: true, title: true, durationHours: true, providerId: true, scheduledAt: true, maxParticipants: true },
            });
            if (!workshop) throw new Error('No se encuentra el taller demo próximo. Ejecuta `npm run seed:demo-workshops`.');
            const seat = await tx.workshop.updateMany({
                where: { id: workshop.id, bookedCount: { lt: workshop.maxParticipants } },
                data: { bookedCount: { increment: 1 } },
            });
            if (seat.count === 0) throw new Error('El taller demo no tiene plazas libres.');
            const exW = await tx.exchange.create({
                data: {
                    workshopId: workshop.id,
                    requesterId: adminUser.id,
                    providerId: workshop.providerId,
                    hoursAmount: workshop.durationHours,
                    status: ExchangeStatus.ACCEPTED,
                    scheduledAt: workshop.scheduledAt,
                    createdAt: ago(1),
                    updatedAt: ago(1),
                },
            });
            ledger.push({
                userId: adminUser.id,
                exchangeId: exW.id,
                type: TransactionType.ESCROW_HOLD,
                amount: workshop.durationHours,
                description: `Retención Escrow por reserva en el taller: ${workshop.title}`,
                createdAt: ago(1),
            });
            move(adminUser.id, -workshop.durationHours, workshop.durationHours);
            counts.exchanges++;

            // 6. Disputa ABIERTA entre dos usuarios demo, para resolverla desde /admin/disputes
            const disputed = await tx.service.findFirst({
                where: {
                    status: ServiceStatus.ACTIVE,
                    hoursCost: { lte: 1.5 },
                    provider: { email: { endsWith: `@${DEMO_DOMAIN}` } },
                    category: 'Hogar',
                },
                select: { id: true, title: true, providerId: true, hoursCost: true },
            });
            if (!disputed) throw new Error('No se encuentra un servicio demo para la disputa.');
            const requesterD = pickPayer(disputed.hoursCost, [disputed.providerId]);
            const exD = await tx.exchange.create({
                data: {
                    serviceId: disputed.id,
                    requesterId: requesterD.id,
                    providerId: disputed.providerId,
                    hoursAmount: disputed.hoursCost,
                    status: ExchangeStatus.DISPUTED,
                    scheduledAt: ago(4),
                    createdAt: ago(8),
                    updatedAt: ago(2),
                },
            });
            ledger.push({
                userId: requesterD.id,
                exchangeId: exD.id,
                type: TransactionType.ESCROW_HOLD,
                amount: disputed.hoursCost,
                description: `Retención Escrow por solicitud: ${disputed.title}`,
                createdAt: ago(8),
            });
            move(requesterD.id, -disputed.hoursCost, disputed.hoursCost);
            await tx.message.create({
                data: {
                    exchangeId: exD.id,
                    senderId: requesterD.id,
                    content: 'Te estuve esperando el sábado y no apareciste. ¿Qué pasó?',
                    createdAt: ago(3, 20),
                },
            });
            await tx.message.create({
                data: {
                    exchangeId: exD.id,
                    senderId: disputed.providerId,
                    content: 'Yo entendí que era el domingo. Fui y no había nadie.',
                    createdAt: ago(3, 18),
                },
            });
            counts.messages += 2;
            await tx.dispute.create({
                data: {
                    exchangeId: exD.id,
                    openedById: requesterD.id,
                    reason:
                        'La sesión no se llegó a hacer: cada uno entendió un día distinto. Pido que se me devuelvan las horas retenidas.',
                    createdAt: ago(2),
                    updatedAt: ago(2),
                },
            });
            counts.exchanges++;

            await tx.transaction.createMany({ data: ledger });

            // 7. Notificaciones sin leer para el admin
            await tx.notification.createMany({
                data: [
                    {
                        userId: adminUser.id,
                        type: NotificationType.EXCHANGE_REQUESTED,
                        title: 'Nueva solicitud de intercambio',
                        body: `${requesterA.name} quiere reservar «${ADMIN_SERVICE_TITLE}».`,
                        link: `/exchanges/${exA.id}`,
                        createdAt: ago(0, 5),
                    },
                    {
                        userId: adminUser.id,
                        type: NotificationType.NEW_MESSAGE,
                        title: 'Nuevo mensaje',
                        body: `${providerB.name}: Fijo la fecha en la agenda. ¡Nos vemos!`,
                        link: `/exchanges/${exB.id}`,
                        createdAt: ago(2, 18),
                    },
                    {
                        userId: adminUser.id,
                        type: NotificationType.EXCHANGE_DISPUTED,
                        title: 'Nueva disputa abierta',
                        body: `${requesterD.name} ha abierto una incidencia en «${disputed.title}».`,
                        link: '/admin/disputes',
                        createdAt: ago(2),
                    },
                    {
                        userId: adminUser.id,
                        type: NotificationType.NEW_REVIEW,
                        title: 'Nueva valoración',
                        body: `${requesterC.name} te ha valorado con 5 estrellas.`,
                        link: `/exchanges/${exC.id}`,
                        createdAt: ago(9),
                    },
                ],
            });
            counts.notifications += 4;

            // 8. Saldos (ajuste relativo) y reputación del admin
            for (const [id, d] of delta) {
                if (Math.abs(d.available) < 1e-9 && Math.abs(d.held) < 1e-9) continue;
                await tx.user.update({
                    where: { id },
                    data: {
                        availableHours: { increment: Math.round(d.available * 100) / 100 },
                        heldHours: { increment: Math.round(d.held * 100) / 100 },
                    },
                });
            }
            const agg = await tx.review.aggregate({
                where: { targetId: adminUser.id },
                _avg: { rating: true },
                _count: { _all: true },
            });
            await tx.user.update({
                where: { id: adminUser.id },
                data: {
                    ratingAvg: Number((agg._avg.rating ?? 0).toFixed(2)),
                    ratingCount: agg._count._all,
                },
            });

            const result = {
                ...counts,
                adminDisponible: available.get(adminUser.id),
                adminRetenido: delta.get(adminUser.id)?.held,
            };
            if (process.env.DRY_RUN) {
                throw new DryRun(JSON.stringify(result));
            }
            return result;
        },
        { timeout: 60_000, maxWait: 20_000 }
    );

    console.log('✅ Actividad de demostración del admin insertada:', summary);
}

main()
    .catch((error) => {
        if (error instanceof DryRun) {
            console.log('🧪 Prueba en seco (no se ha guardado nada):', error.message);
            return;
        }
        console.error('❌ No se ha insertado nada (la transacción se ha deshecho):', error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
