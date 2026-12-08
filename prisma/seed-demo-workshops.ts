/**
 * Talleres de demostración para ChronoShare (Hito 3, Bloque 3.5).
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra nada. Los únicos cambios en datos existentes son los
 *   saldos y la reputación de los usuarios demo, que se ajustan de forma relativa
 *   (increment/decrement) para reflejar los asientos que se insertan.
 * - Idempotente: si ya hay talleres de usuarios demo, no hace nada.
 * - Atómico: todo en una única transacción.
 * - Contabilidad coherente: mismos asientos que la aplicación (ESCROW_HOLD,
 *   ESCROW_RELEASE, EXPENSE, INCOME y COMMUNITY_RESERVE sin usuario), así que se
 *   mantiene «emitidas = en circulación + retenidas + fondo».
 *
 * Necesita los usuarios demo de `npm run seed:demo`.
 *
 * Uso:  npm run seed:demo-workshops
 *       DRY_RUN=1 npm run seed:demo-workshops   (lo calcula todo y deshace la transacción)
 */
import {
    ExchangeStatus,
    Prisma,
    PrismaClient,
    ServiceModality,
    TransactionType,
    WorkshopStatus,
} from '@prisma/client';
import { computeWorkshopSplit } from '../src/lib/workshop-rules';

const prisma = new PrismaClient();

/** Fuerza el rollback de la transacción en una prueba en seco. */
class DryRun extends Error {}

const DEMO_DOMAIN = 'demo.chronoshare.es';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Fecha a `days` días de hoy (negativo = pasado) a la hora indicada (hora local del servidor). */
function atDay(days: number, hour: number) {
    const d = new Date(Date.now() + days * DAY_MS);
    d.setHours(hour, 0, 0, 0);
    return d;
}

type Scenario = {
    providerEmail: string;
    title: string;
    description: string;
    category: string;
    modality: ServiceModality;
    durationHours: number;
    maxParticipants: number;
    scheduledAt: Date;
    /** Días antes del taller en que se publicó. */
    publishedDaysBefore: number;
    /** Asistentes que confirman (COMPLETED); solo en talleres pasados. */
    completed: number;
    /** Reservas activas (ACCEPTED): en talleres futuros o pasados sin confirmar todavía. */
    accepted: number;
    /** Si el ponente lo cancela: número de reservas que se devolvieron. */
    cancelledBookings?: number;
};

const REVIEW_COMMENTS = [
    'Muy bien explicado y con ejemplos prácticos. ¡Repetiría!',
    'Se nota que domina el tema. Muy útil.',
    'Taller ameno y bien organizado.',
    'Me llevo apuntes y ejercicios para seguir practicando.',
];

const SCENARIOS = (emails: string[]): Scenario[] => [
    // Pasados: generan saldo en el Fondo Comunitario
    {
        providerEmail: emails[1],
        title: 'Git y GitHub desde cero',
        description:
            'Repositorios, commits, ramas y pull requests con ejemplos reales. Ideal para prácticas en grupo y el TFG. Trae el portátil con Git instalado.',
        category: 'Tecnología',
        modality: ServiceModality.IN_PERSON,
        durationHours: 1.5,
        maxParticipants: 12,
        scheduledAt: atDay(-12, 17),
        publishedDaysBefore: 9,
        completed: 8,
        accepted: 1, // una asistente aún no ha confirmado
    },
    {
        providerEmail: emails[4],
        title: 'Inglés para entrevistas de trabajo',
        description:
            'Preguntas típicas, cómo hablar de tu experiencia y simulacros por parejas. Nivel B1 o superior.',
        category: 'Idiomas',
        modality: ServiceModality.ONLINE,
        durationHours: 1,
        maxParticipants: 6,
        scheduledAt: atDay(-26, 19),
        publishedDaysBefore: 7,
        completed: 5,
        accepted: 0,
    },
    // Próximos: con reservas para que se vea el reparto en vivo
    {
        providerEmail: emails[0],
        title: 'Técnicas de estudio para los exámenes de enero',
        description:
            'Planificación por bloques, técnica Pomodoro, repaso espaciado y cómo hacer buenos resúmenes. Con plantillas para descargar.',
        category: 'Académico',
        modality: ServiceModality.ONLINE,
        durationHours: 1,
        maxParticipants: 8,
        scheduledAt: atDay(3, 18),
        publishedDaysBefore: 6,
        completed: 0,
        accepted: 7, // casi lleno
    },
    {
        providerEmail: emails[6],
        title: 'Excel para el TFG: tablas dinámicas y gráficos',
        description:
            'De los datos en bruto a gráficos listos para la memoria: limpieza, tablas dinámicas y formato. Lleva tus propios datos si quieres.',
        category: 'Tecnología',
        modality: ServiceModality.IN_PERSON,
        durationHours: 2,
        maxParticipants: 10,
        scheduledAt: atDay(6, 16),
        publishedDaysBefore: 4,
        completed: 0,
        accepted: 2,
    },
    {
        providerEmail: emails[10],
        title: 'Cocina de táper: menú semanal por 25 €',
        description:
            'Planificamos juntos un menú de lunes a viernes, lista de la compra y trucos para cocinar en dos horas el domingo.',
        category: 'Hogar',
        modality: ServiceModality.ONLINE,
        durationHours: 1.5,
        maxParticipants: 15,
        scheduledAt: atDay(10, 12),
        publishedDaysBefore: 1,
        completed: 0,
        accepted: 0,
    },
    // Cancelado por el ponente: las reservas se devolvieron
    {
        providerEmail: emails[3],
        title: 'Primeros pasos con Python',
        description: 'Variables, bucles y funciones con pequeños ejercicios. Sin conocimientos previos.',
        category: 'Tecnología',
        modality: ServiceModality.ONLINE,
        durationHours: 1.5,
        maxParticipants: 10,
        scheduledAt: atDay(2, 18),
        publishedDaysBefore: 8,
        completed: 0,
        accepted: 0,
        cancelledBookings: 2,
    },
];

async function main() {
    const already = await prisma.workshop.count({
        where: { provider: { email: { endsWith: `@${DEMO_DOMAIN}` } } },
    });
    if (already > 0) {
        console.log(`ℹ️  Ya hay ${already} talleres de usuarios demo. No se inserta nada.`);
        return;
    }

    const summary = await prisma.$transaction(
        async (tx) => {
            const users = await tx.user.findMany({
                where: { email: { endsWith: `@${DEMO_DOMAIN}` } },
                select: { id: true, email: true, availableHours: true },
                orderBy: { email: 'asc' },
            });
            if (users.length < 12) {
                throw new Error('Faltan usuarios demo: ejecuta antes `npm run seed:demo`.');
            }

            // Saldo disponible en memoria para elegir asistentes con horas suficientes
            const available = new Map(users.map((u) => [u.id, u.availableHours]));
            const balanceDelta = new Map<string, { available: number; held: number }>();
            const addDelta = (id: string, a: number, h: number) => {
                const d = balanceDelta.get(id) ?? { available: 0, held: 0 };
                d.available += a;
                d.held += h;
                balanceDelta.set(id, d);
                available.set(id, (available.get(id) ?? 0) + a);
            };

            const byEmail = new Map(users.map((u) => [u.email, u]));
            const scenarios = SCENARIOS(users.map((u) => u.email));
            const ratedProviders = new Set<string>();
            const counts = { workshops: 0, bookings: 0, completed: 0, cancelled: 0, reviews: 0, fund: 0 };
            let rotation = 0;

            for (const sc of scenarios) {
                const provider = byEmail.get(sc.providerEmail)!;
                const total = sc.completed + sc.accepted + (sc.cancelledBookings ?? 0);
                const createdAt = new Date(sc.scheduledAt.getTime() - sc.publishedDaysBefore * DAY_MS);
                const isPast = sc.scheduledAt.getTime() <= Date.now();

                // Asistentes: rotando entre usuarios demo con saldo suficiente
                const attendees: string[] = [];
                for (let tries = 0; attendees.length < total && tries < users.length * 2; tries++) {
                    const u = users[rotation++ % users.length];
                    if (u.id === provider.id || attendees.includes(u.id)) continue;
                    if ((available.get(u.id) ?? 0) < sc.durationHours) continue;
                    attendees.push(u.id);
                    addDelta(u.id, -sc.durationHours, 0); // reserva provisional del saldo
                }
                if (attendees.length < total) {
                    throw new Error(`No hay suficientes usuarios demo con saldo para «${sc.title}».`);
                }
                attendees.forEach((id) => addDelta(id, sc.durationHours, 0)); // se aplica abajo, asiento a asiento

                const isCancelled = (sc.cancelledBookings ?? 0) > 0;
                const bookedCount = isCancelled ? 0 : sc.completed + sc.accepted;
                const workshop = await tx.workshop.create({
                    data: {
                        title: sc.title,
                        description: sc.description,
                        category: sc.category,
                        modality: sc.modality,
                        durationHours: sc.durationHours,
                        maxParticipants: sc.maxParticipants,
                        bookedCount,
                        scheduledAt: sc.scheduledAt,
                        status: isCancelled ? WorkshopStatus.CANCELLED : WorkshopStatus.OPEN,
                        providerId: provider.id,
                        createdAt,
                        updatedAt: createdAt,
                    },
                });
                counts.workshops++;

                // Reparto con las plazas reservadas al empezar (igual que completeExchange)
                const split = computeWorkshopSplit(sc.durationHours, bookedCount);
                const ledger: Prisma.TransactionCreateManyInput[] = [];

                for (const [i, requesterId] of attendees.entries()) {
                    const status =
                        i < sc.completed
                            ? ExchangeStatus.COMPLETED
                            : i < sc.completed + sc.accepted
                                ? ExchangeStatus.ACCEPTED
                                : ExchangeStatus.CANCELLED;
                    const bookedAt = new Date(createdAt.getTime() + (i + 1) * 5 * HOUR_MS);
                    const closedAt =
                        status === ExchangeStatus.COMPLETED
                            ? new Date(sc.scheduledAt.getTime() + (2 + i) * HOUR_MS)
                            : status === ExchangeStatus.CANCELLED
                                ? new Date(Math.min(Date.now(), sc.scheduledAt.getTime() - DAY_MS))
                                : bookedAt;

                    const exchange = await tx.exchange.create({
                        data: {
                            workshopId: workshop.id,
                            requesterId,
                            providerId: provider.id,
                            hoursAmount: sc.durationHours,
                            status,
                            scheduledAt: sc.scheduledAt,
                            createdAt: bookedAt,
                            updatedAt: closedAt,
                        },
                    });
                    counts.bookings++;

                    ledger.push({
                        userId: requesterId,
                        exchangeId: exchange.id,
                        type: TransactionType.ESCROW_HOLD,
                        amount: sc.durationHours,
                        description: `Retención Escrow por reserva en el taller: ${sc.title}`,
                        createdAt: bookedAt,
                    });
                    addDelta(requesterId, -sc.durationHours, sc.durationHours);

                    if (status === ExchangeStatus.COMPLETED) {
                        ledger.push({
                            userId: requesterId,
                            exchangeId: exchange.id,
                            type: TransactionType.EXPENSE,
                            amount: sc.durationHours,
                            description: `Pago por taller: ${sc.title}`,
                            createdAt: closedAt,
                        });
                        ledger.push({
                            userId: provider.id,
                            exchangeId: exchange.id,
                            type: TransactionType.INCOME,
                            amount: split.providerPerBooking,
                            description: `Ingreso por taller: ${sc.title}`,
                            createdAt: closedAt,
                        });
                        addDelta(requesterId, 0, -sc.durationHours);
                        addDelta(provider.id, split.providerPerBooking, 0);
                        if (split.fundPerBooking > 0) {
                            ledger.push({
                                userId: null,
                                exchangeId: exchange.id,
                                type: TransactionType.COMMUNITY_RESERVE,
                                amount: split.fundPerBooking,
                                description: `Aportación al Fondo Comunitario del taller: ${sc.title}`,
                                createdAt: closedAt,
                            });
                            counts.fund += split.fundPerBooking;
                        }
                        counts.completed++;

                        // La mayoría de asistentes valoran al ponente
                        if (i % 4 !== 3) {
                            await tx.review.create({
                                data: {
                                    exchangeId: exchange.id,
                                    authorId: requesterId,
                                    targetId: provider.id,
                                    rating: i % 3 === 2 ? 4 : 5,
                                    comment: REVIEW_COMMENTS[i % REVIEW_COMMENTS.length],
                                    createdAt: closedAt,
                                },
                            });
                            ratedProviders.add(provider.id);
                            counts.reviews++;
                        }
                    } else if (status === ExchangeStatus.CANCELLED) {
                        ledger.push({
                            userId: requesterId,
                            exchangeId: exchange.id,
                            type: TransactionType.ESCROW_RELEASE,
                            amount: sc.durationHours,
                            description: `Devolución Escrow por cancelación del taller: ${sc.title}`,
                            createdAt: closedAt,
                        });
                        addDelta(requesterId, sc.durationHours, -sc.durationHours);
                        counts.cancelled++;
                    }
                }
                await tx.transaction.createMany({ data: ledger });

                if (!isPast && sc.completed > 0) {
                    throw new Error(`«${sc.title}»: un taller futuro no puede tener asistencias confirmadas.`);
                }
            }

            // Saldos: ajuste relativo con el resultado neto de los asientos insertados
            for (const [id, d] of balanceDelta) {
                if (Math.abs(d.available) < 1e-9 && Math.abs(d.held) < 1e-9) continue;
                await tx.user.update({
                    where: { id },
                    data: {
                        availableHours: { increment: Math.round(d.available * 100) / 100 },
                        heldHours: { increment: Math.round(d.held * 100) / 100 },
                    },
                });
            }

            // Reputación de los ponentes valorados: recalculada con todas sus reseñas
            for (const id of ratedProviders) {
                const agg = await tx.review.aggregate({
                    where: { targetId: id },
                    _avg: { rating: true },
                    _count: { _all: true },
                });
                await tx.user.update({
                    where: { id },
                    data: {
                        ratingAvg: Number((agg._avg.rating ?? 0).toFixed(2)),
                        ratingCount: agg._count._all,
                    },
                });
            }

            const result = { ...counts, fund: Math.round(counts.fund * 100) / 100 };
            if (process.env.DRY_RUN) {
                throw new DryRun(JSON.stringify(result));
            }
            return result;
        },
        { timeout: 120_000, maxWait: 20_000 }
    );

    console.log('✅ Talleres de demostración insertados:', summary);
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
