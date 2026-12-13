/**
 * Datos de demostración de la propuesta rápida de horario (Hito 7.2).
 *
 * Busca un intercambio activo de la cuenta de evaluación (admin@gmail.com),
 * que no sea una reserva de taller, y deja en su chat una propuesta de la otra
 * persona con 3 huecos en los próximos días (17:00 de mañana, 10:30 de pasado
 * mañana y 18:00 dentro de 3 días, hora de Madrid). Así, en la demo, admin
 * puede aceptar un hueco con un clic.
 *
 * Como los huecos caducan, hay que volver a ejecutarlo antes de cada demo. Si
 * ya hay una propuesta pendiente con todos los huecos en el futuro, no hace
 * nada; si alguno ya ha pasado, la marca como «sustituida» y crea otra.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - No borra nada ni toca horas ni asientos: solo añade un mensaje y un aviso.
 *
 * Uso:  npm run seed:demo-horarios
 */
import { ExchangeStatus, MessageType, NotificationType, PrismaClient, ScheduleProposalStatus } from '@prisma/client';
import { formatSlot, proposalSummary } from '../src/lib/schedule-proposal-shared';

const prisma = new PrismaClient();
const ADMIN_EMAIL = 'admin@gmail.com';

/** Fecha de hoy + `days` a la hora indicada en Madrid (respeta el horario de verano) */
function madridSlot(days: number, hour: number, minute: number): Date {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() + days * 86_400_000));
    const guess = new Date(`${ymd}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
    const madridHour = Number(
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(guess)
    );
    return new Date(guess.getTime() - (madridHour - hour) * 3_600_000);
}

async function main() {
    const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL }, select: { id: true } });
    if (!admin) throw new Error(`No existe el usuario ${ADMIN_EMAIL}.`);

    const exchanges = await prisma.exchange.findMany({
        where: {
            status: { in: [ExchangeStatus.PENDING, ExchangeStatus.ACCEPTED] },
            workshopId: null,
            OR: [{ requesterId: admin.id }, { providerId: admin.id }],
            requester: { isAnonymized: false },
            provider: { isAnonymized: false },
        },
        orderBy: { createdAt: 'desc' },
        select: {
            id: true,
            requesterId: true,
            providerId: true,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
            service: { select: { title: true } },
            helpRequest: { select: { title: true } },
            messages: {
                where: { type: MessageType.SCHEDULE_PROPOSAL, proposalStatus: ScheduleProposalStatus.PENDING },
                select: { id: true, proposedSlots: true },
            },
        },
    });
    // Mejor uno con una propuesta pendiente (para reutilizarla) o, si no, el más reciente
    const exchange = exchanges.find((e) => e.messages.length > 0) ?? exchanges[0];
    if (!exchange) throw new Error('admin no tiene intercambios activos. Solicita un servicio con otra cuenta y vuelve a ejecutarlo.');

    const title = exchange.service?.title ?? exchange.helpRequest?.title ?? 'Intercambio';
    const pending = exchange.messages[0];
    if (pending && pending.proposedSlots.every((s) => s.getTime() > Date.now())) {
        console.log(`= Ya hay una propuesta pendiente en «${title}»: /exchanges/${exchange.id}`);
        return;
    }

    const adminIsRequester = exchange.requesterId === admin.id;
    const otherId = adminIsRequester ? exchange.providerId : exchange.requesterId;
    const otherName = adminIsRequester ? exchange.provider.name : exchange.requester.name;
    const slots = [madridSlot(1, 17, 0), madridSlot(2, 10, 30), madridSlot(3, 18, 0)];

    await prisma.$transaction(async (tx) => {
        if (pending) {
            await tx.message.update({ where: { id: pending.id }, data: { proposalStatus: ScheduleProposalStatus.SUPERSEDED } });
        }
        await tx.message.create({
            data: {
                exchangeId: exchange.id,
                senderId: otherId,
                type: MessageType.SCHEDULE_PROPOSAL,
                content: proposalSummary(slots),
                proposedSlots: slots,
                proposalStatus: ScheduleProposalStatus.PENDING,
            },
        });
        await tx.notification.create({
            data: {
                userId: admin.id,
                type: NotificationType.SCHEDULE_PROPOSED,
                title: `${otherName} te propone horario`,
                body: `3 huecos para «${title}». Elige el que te venga bien.`,
                link: `/exchanges/${exchange.id}`,
            },
        });
    });

    console.log(`+ ${otherName} propone horario a admin en «${title}»:`);
    for (const s of slots) console.log(`  · ${formatSlot(s)}`);
    console.log(`  Ábrelo como ${ADMIN_EMAIL}: /exchanges/${exchange.id}`);
}

main()
    .catch((err) => {
        console.error('❌', err instanceof Error ? err.message : err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
