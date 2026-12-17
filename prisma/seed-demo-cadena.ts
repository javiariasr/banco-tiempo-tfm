/**
 * Datos de demostración de la cadena de intercambio (Hito 7.4).
 *
 * Crea 3 solicitudes de ayuda que forman una cadena de 3 personas con la
 * cuenta de evaluación (admin@gmail.com):
 *   admin ayuda a B (solicitud de B que encaja con un servicio de admin),
 *   B ayuda a C (solicitud de C que encaja con un servicio de B) y
 *   C ayuda a admin (solicitud de admin que encaja con un servicio de C).
 * Los títulos se forman a partir de los servicios reales, para que coincidan
 * la categoría y las palabras. B y C son usuarios demo con servicios activos,
 * a ser posible de la misma universidad que admin.
 *
 * Se puede ejecutar varias veces: si una solicitud ya existe (mismo autor y
 * título, abierta) no se vuelve a crear.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - No borra nada ni toca horas ni asientos: solo añade solicitudes de ayuda.
 *
 * Uso:  npm run seed:demo-cadena
 */
import { HelpRequestStatus, PrismaClient, ServiceModality, ServiceStatus } from '@prisma/client';
import { keywords } from '../src/lib/matching-core';

const prisma = new PrismaClient();
const ADMIN_EMAIL = 'admin@gmail.com';
const DEMO_DOMAIN = 'demo.chronoshare.es';

type Svc = { id: string; title: string; category: string; providerId: string; provider: { name: string; universityId: string | null } };

async function ensureRequest(requesterId: string, requesterName: string, target: Svc) {
    const title = `Busco ayuda: ${target.title}`.slice(0, 100);
    const existing = await prisma.helpRequest.findFirst({
        where: { requesterId, title, status: HelpRequestStatus.OPEN },
        select: { id: true },
    });
    if (existing) {
        console.log(`= ${requesterName}: «${title}» ya existe`);
        return;
    }
    await prisma.helpRequest.create({
        data: {
            requesterId,
            title,
            description: `Me vendría bien alguien que sepa de esto: ${target.title.toLowerCase()}. Puede ser en línea, cuando nos venga bien a los dos.`,
            category: target.category,
            modality: ServiceModality.ONLINE,
            hoursOffered: 1,
        },
    });
    console.log(`+ ${requesterName}: «${title}» (${target.category})`);
}

async function main() {
    const admin = await prisma.user.findUnique({
        where: { email: ADMIN_EMAIL },
        select: { id: true, name: true, universityId: true },
    });
    if (!admin) throw new Error(`No existe el usuario ${ADMIN_EMAIL}.`);

    const select = {
        id: true,
        title: true,
        category: true,
        providerId: true,
        provider: { select: { name: true, universityId: true } },
    } as const;
    const usable = (s: Svc) => keywords(s.title).size > 0;

    const adminService = (
        await prisma.service.findMany({ where: { providerId: admin.id, status: ServiceStatus.ACTIVE }, select, orderBy: { createdAt: 'asc' } })
    ).find(usable);
    if (!adminService) throw new Error('admin no tiene servicios activos con un título utilizable.');

    const demoServices = (
        await prisma.service.findMany({
            where: {
                status: ServiceStatus.ACTIVE,
                provider: { email: { endsWith: `@${DEMO_DOMAIN}` }, isAnonymized: false },
            },
            select,
            orderBy: [{ provider: { name: 'asc' } }, { createdAt: 'asc' }],
        })
    ).filter(usable);

    // Primero los de la misma universidad que admin; un servicio por persona
    const sameUni = (s: Svc) => (admin.universityId && s.provider.universityId === admin.universityId ? 0 : 1);
    const byPerson = new Map<string, Svc>();
    for (const s of [...demoServices].sort((a, b) => sameUni(a) - sameUni(b))) {
        if (!byPerson.has(s.providerId)) byPerson.set(s.providerId, s);
    }
    const [serviceB, serviceC] = [...byPerson.values()];
    if (!serviceB || !serviceC) throw new Error('Hacen falta 2 usuarios demo con servicios activos. Ejecuta antes npm run seed:demo.');

    console.log(`Cadena: ${admin.name} → ${serviceB.provider.name} → ${serviceC.provider.name} → ${admin.name}`);
    await ensureRequest(serviceB.providerId, serviceB.provider.name, adminService); // admin ayuda a B
    await ensureRequest(serviceC.providerId, serviceC.provider.name, serviceB); // B ayuda a C
    await ensureRequest(admin.id, admin.name, serviceC); // C ayuda a admin
    console.log('Inicia sesión como admin y abre la portada (/).');
}

main()
    .catch((err) => {
        console.error('❌', err instanceof Error ? err.message : err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
