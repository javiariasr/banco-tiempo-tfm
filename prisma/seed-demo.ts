/**
 * Datos de demostración para ChronoShare (Hito 3, Bloque 3.4).
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra ni modifica ningún dato que ya exista.
 * - Idempotente: si ya hay usuarios demo (email @demo.chronoshare.es), no hace nada.
 * - Atómico: todo se inserta en una única transacción; si algo falla, no queda nada a medias.
 * - Contabilidad coherente: genera exactamente los mismos asientos que la aplicación
 *   (WELCOME_BONUS, ESCROW_HOLD, ESCROW_RELEASE, EXPENSE, INCOME), así que se mantiene
 *   «emitidas = en circulación + retenidas».
 * - Determinista: usa un generador pseudoaleatorio con semilla fija.
 *
 * Los usuarios demo no tienen cuenta en Supabase Auth: no pueden iniciar sesión,
 * solo aportan actividad visible en el marketplace, los perfiles y /impact.
 *
 * Uso:  npm run seed:demo
 */
import {
    ExchangeStatus,
    HelpOfferStatus,
    HelpRequestStatus,
    Prisma,
    PrismaClient,
    ServiceModality,
    TransactionType,
} from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_DOMAIN = 'demo.chronoshare.es';
const WELCOME_BONUS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

// Generador pseudoaleatorio determinista (mulberry32)
function makeRandom(seed: number) {
    let a = seed;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const random = makeRandom(20261207);
const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

// Universidades y centros (catálogo RUCT ya cargado)
const CAMPUSES = [
    { university: 'Complutense de Madrid', centers: ['Informática', 'Filología'] },
    { university: 'Politécnica de Madrid', centers: ['Telecomunicación', 'Industriales'] },
    { university: 'Autónoma de Madrid', centers: ['Ciencias', 'Derecho'] },
    { university: 'Carlos III de Madrid', centers: ['Politécnica', 'Ciencias Sociales'] },
];

const PEOPLE = [
    'Marta Ruiz', 'Diego Navarro', 'Irene Molina', 'Pablo Ortega',
    'Sara Delgado', 'Hugo Castro', 'Claudia Rubio', 'Álvaro Serrano',
    'Nerea Gil', 'Adrián Romero', 'Paula Vidal', 'Sergio Herrero',
    'Laura Méndez', 'Javier Prieto', 'Elena Cano', 'Mario Fuentes',
];

const SERVICE_TEMPLATES: { title: string; description: string; category: string; hours: number }[] = [
    { title: 'Repaso de Cálculo I y II', description: 'Resolvemos ejercicios de límites, derivadas e integrales paso a paso, con exámenes de años anteriores.', category: 'Académico', hours: 1.5 },
    { title: 'Ayuda con Estadística y R', description: 'Contrastes de hipótesis, regresión y gráficos en R para prácticas y TFG.', category: 'Académico', hours: 1 },
    { title: 'Corrección de trabajos académicos', description: 'Reviso estructura, citas en APA y redacción de trabajos y memorias.', category: 'Académico', hours: 1 },
    { title: 'Conversación en inglés (B2-C1)', description: 'Sesiones de conversación para preparar entrevistas, presentaciones o el examen de Cambridge.', category: 'Idiomas', hours: 1 },
    { title: 'Francés para principiantes', description: 'Primeros pasos en francés: pronunciación, vocabulario básico y conversación sencilla.', category: 'Idiomas', hours: 1 },
    { title: 'Alemán para Erasmus', description: 'Lo imprescindible para sobrevivir el primer mes de Erasmus en Alemania.', category: 'Idiomas', hours: 1.5 },
    { title: 'Iniciación a Python', description: 'Variables, bucles, funciones y pequeños scripts útiles para el día a día.', category: 'Tecnología', hours: 1.5 },
    { title: 'Excel avanzado y tablas dinámicas', description: 'Fórmulas, tablas dinámicas y gráficos para prácticas y trabajos de grupo.', category: 'Tecnología', hours: 1 },
    { title: 'Puesta a punto de portátiles', description: 'Limpieza de software, copias de seguridad y optimización de tu ordenador.', category: 'Tecnología', hours: 1 },
    { title: 'Diseño de CV y LinkedIn', description: 'Te ayudo a montar un CV claro y a mejorar tu perfil de LinkedIn.', category: 'Otros', hours: 1 },
    { title: 'Ayuda con mudanzas en el piso', description: 'Una mano para cargar cajas y montar muebles en tu nuevo piso de estudiantes.', category: 'Hogar', hours: 2 },
    { title: 'Cocina sana y barata', description: 'Planificación de menús semanales y recetas fáciles con poco presupuesto.', category: 'Hogar', hours: 1 },
    { title: 'Pequeñas reparaciones de bici', description: 'Cambio de cámara, ajuste de frenos y cambios. Trae tu bici.', category: 'Hogar', hours: 0.5 },
    { title: 'Fotografía con el móvil', description: 'Composición, luz y edición básica para sacar mejores fotos con tu móvil.', category: 'Otros', hours: 1 },
];

const REVIEW_COMMENTS = [
    'Muy claro explicando, repetiría sin dudarlo.',
    'Puntual y con mucha paciencia. ¡Gracias!',
    'Me ha resuelto justo lo que necesitaba.',
    'Muy buen ambiente, se nota que le gusta enseñar.',
    'Todo perfecto, muy recomendable.',
    null,
];

interface DemoUser {
    id: string;
    available: number;
    held: number;
    campus: number;
    ratings: number[];
}

async function resolveCampuses(tx: Prisma.TransactionClient) {
    const result: { universityId: string; centerIds: string[] }[] = [];
    for (const campus of CAMPUSES) {
        const university = await tx.university.findFirst({
            where: { name: { contains: campus.university } },
            select: { id: true },
        });
        if (!university) {
            throw new Error(`No se encuentra la universidad «${campus.university}» en el catálogo RUCT.`);
        }
        const centerIds: string[] = [];
        for (const name of campus.centers) {
            const center =
                (await tx.campusCenter.findFirst({
                    where: { universityId: university.id, name: { contains: name } },
                    select: { id: true },
                })) ??
                (await tx.campusCenter.findFirst({
                    where: { universityId: university.id },
                    orderBy: { name: 'asc' },
                    skip: centerIds.length,
                    select: { id: true },
                }));
            if (!center) throw new Error(`Sin centros para «${campus.university}».`);
            centerIds.push(center.id);
        }
        result.push({ universityId: university.id, centerIds });
    }
    return result;
}

async function main() {
    const existing = await prisma.user.count({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } } });
    if (existing > 0) {
        console.log(`ℹ️  Ya hay ${existing} usuarios demo (@${DEMO_DOMAIN}). No se inserta nada.`);
        return;
    }

    const summary = await prisma.$transaction(
        async (tx) => {
            const campuses = await resolveCampuses(tx);
            const users: DemoUser[] = [];

            // 1. Usuarios con su bono de bienvenida (mismo asiento que el alta real)
            for (const [i, name] of PEOPLE.entries()) {
                const campus = i % campuses.length;
                const { universityId, centerIds } = campuses[campus];
                const createdAt = daysAgo(170 - i * 3);
                const slug = name
                    .normalize('NFD')
                    .replace(/[̀-ͯ]/g, '')
                    .toLowerCase()
                    .replace(/\s+/g, '.');
                const user = await tx.user.create({
                    data: {
                        email: `${slug}@${DEMO_DOMAIN}`,
                        name,
                        bio: 'Perfil de demostración creado para mostrar la actividad de la plataforma.',
                        universityId,
                        campusCenterId: centerIds[Math.floor(i / campuses.length) % centerIds.length],
                        availableHours: WELCOME_BONUS,
                        heldHours: 0,
                        createdAt,
                    },
                });
                await tx.transaction.create({
                    data: {
                        userId: user.id,
                        type: TransactionType.WELCOME_BONUS,
                        amount: WELCOME_BONUS,
                        description: 'Bono de bienvenida',
                        createdAt,
                    },
                });
                users.push({ id: user.id, available: WELCOME_BONUS, held: 0, campus, ratings: [] });
            }

            // 2. Servicios: cada usuario ofrece uno o dos
            const services: { id: string; providerIdx: number; title: string; hours: number }[] = [];
            for (const [i] of users.entries()) {
                const count = i % 3 === 0 ? 2 : 1;
                for (let k = 0; k < count; k++) {
                    const tpl = SERVICE_TEMPLATES[(i * 2 + k * 5) % SERVICE_TEMPLATES.length];
                    const service = await tx.service.create({
                        data: {
                            title: tpl.title,
                            description: tpl.description,
                            category: tpl.category,
                            hoursCost: tpl.hours,
                            modality: random() < 0.5 ? ServiceModality.ONLINE : ServiceModality.IN_PERSON,
                            providerId: users[i].id,
                            createdAt: daysAgo(160 - i * 3),
                        },
                    });
                    services.push({ id: service.id, providerIdx: i, title: tpl.title, hours: tpl.hours });
                }
            }

            const counts = { completed: 0, accepted: 0, pending: 0, cancelled: 0, reviews: 0, helpRequests: 0 };

            // Crea un intercambio con sus asientos, respetando siempre el saldo
            async function createExchange(opts: {
                requesterIdx: number;
                providerIdx: number;
                hours: number;
                title: string;
                status: ExchangeStatus;
                createdDaysAgo: number;
                serviceId?: string;
                helpRequestId?: string;
            }) {
                const requester = users[opts.requesterIdx];
                const provider = users[opts.providerIdx];
                if (requester.available < opts.hours || opts.requesterIdx === opts.providerIdx) return null;

                const createdAt = daysAgo(opts.createdDaysAgo);
                const closedAt = new Date(createdAt.getTime() + (1 + Math.floor(random() * 3)) * DAY_MS);
                const isClosed = opts.status === ExchangeStatus.COMPLETED || opts.status === ExchangeStatus.CANCELLED;

                const exchange = await tx.exchange.create({
                    data: {
                        serviceId: opts.serviceId,
                        helpRequestId: opts.helpRequestId,
                        requesterId: requester.id,
                        providerId: provider.id,
                        hoursAmount: opts.hours,
                        status: opts.status,
                        createdAt,
                        updatedAt: isClosed ? closedAt : createdAt,
                    },
                });

                const ledger: Prisma.TransactionCreateManyInput[] = [
                    {
                        userId: requester.id,
                        exchangeId: exchange.id,
                        type: TransactionType.ESCROW_HOLD,
                        amount: opts.hours,
                        description: `Retención Escrow por solicitud: ${opts.title}`,
                        createdAt,
                    },
                ];
                requester.available -= opts.hours;
                requester.held += opts.hours;

                if (opts.status === ExchangeStatus.COMPLETED) {
                    ledger.push(
                        {
                            userId: requester.id,
                            exchangeId: exchange.id,
                            type: TransactionType.EXPENSE,
                            amount: opts.hours,
                            description: `Pago completado por: ${opts.title}`,
                            createdAt: closedAt,
                        },
                        {
                            userId: provider.id,
                            exchangeId: exchange.id,
                            type: TransactionType.INCOME,
                            amount: opts.hours,
                            description: `Cobro recibido por: ${opts.title}`,
                            createdAt: closedAt,
                        }
                    );
                    requester.held -= opts.hours;
                    provider.available += opts.hours;
                    counts.completed++;

                    // Reseñas en ambos sentidos (la mayoría muy positivas)
                    for (const [author, target] of [[requester, provider], [provider, requester]] as const) {
                        if (random() < 0.15) continue;
                        const rating = random() < 0.75 ? 5 : 4;
                        await tx.review.create({
                            data: {
                                exchangeId: exchange.id,
                                authorId: author.id,
                                targetId: target.id,
                                rating,
                                comment: pick(REVIEW_COMMENTS),
                                createdAt: closedAt,
                            },
                        });
                        target.ratings.push(rating);
                        counts.reviews++;
                    }
                } else if (opts.status === ExchangeStatus.CANCELLED) {
                    ledger.push({
                        userId: requester.id,
                        exchangeId: exchange.id,
                        type: TransactionType.ESCROW_RELEASE,
                        amount: opts.hours,
                        description: `Devolución Escrow por cancelación: ${opts.title}`,
                        createdAt: closedAt,
                    });
                    requester.held -= opts.hours;
                    requester.available += opts.hours;
                    counts.cancelled++;
                } else if (opts.status === ExchangeStatus.ACCEPTED) {
                    counts.accepted++;
                } else {
                    counts.pending++;
                }

                await tx.transaction.createMany({ data: ledger });
                return exchange;
            }

            // 3. Intercambios de servicios a lo largo de los últimos ~5 meses.
            //    El 70 % se hace con alguien del mismo campus, para dar vida al ranking.
            for (let n = 0; n < 60; n++) {
                const service = pick(services);
                const sameCampus = users
                    .map((u, idx) => ({ u, idx }))
                    .filter(({ u, idx }) => u.campus === users[service.providerIdx].campus && idx !== service.providerIdx);
                const requesterIdx =
                    random() < 0.7 && sameCampus.length > 0
                        ? pick(sameCampus).idx
                        : Math.floor(random() * users.length);
                const roll = random();
                const status =
                    n >= 54
                        ? roll < 0.5 ? ExchangeStatus.ACCEPTED : ExchangeStatus.PENDING
                        : roll < 0.08 ? ExchangeStatus.CANCELLED : ExchangeStatus.COMPLETED;
                await createExchange({
                    requesterIdx,
                    providerIdx: service.providerIdx,
                    hours: service.hours,
                    title: service.title,
                    status,
                    createdDaysAgo: n >= 54 ? 1 + (n - 54) : 150 - n * 2.4,
                    serviceId: service.id,
                });
            }

            // 4. Tablón «Busco ayuda»: una resuelta, una en curso y una abierta con ofertas
            const helpScenarios: {
                title: string;
                description: string;
                category: string;
                hours: number;
                status: HelpRequestStatus;
                exchangeStatus?: ExchangeStatus;
                daysAgo: number;
            }[] = [
                { title: 'Busco ayuda para preparar Bases de Datos', description: 'Tengo el examen final en dos semanas y me atasco con la normalización y las consultas SQL con JOIN.', category: 'Académico', hours: 2, status: HelpRequestStatus.MATCHED, exchangeStatus: ExchangeStatus.COMPLETED, daysAgo: 40 },
                { title: 'Necesito practicar una entrevista en inglés', description: 'Tengo una entrevista para unas prácticas y quiero hacer un simulacro con preguntas típicas.', category: 'Idiomas', hours: 1, status: HelpRequestStatus.MATCHED, exchangeStatus: ExchangeStatus.ACCEPTED, daysAgo: 3 },
                { title: 'Ayuda para montar un armario de IKEA', description: 'Armario de dos puertas, tengo las herramientas pero no las instrucciones claras ni cuatro manos.', category: 'Hogar', hours: 1.5, status: HelpRequestStatus.OPEN, daysAgo: 2 },
            ];

            for (const [s, scenario] of helpScenarios.entries()) {
                const authorIdx = (s * 5 + 2) % users.length;
                if (users[authorIdx].available < scenario.hours) continue;
                const createdAt = daysAgo(scenario.daysAgo);
                const request = await tx.helpRequest.create({
                    data: {
                        title: scenario.title,
                        description: scenario.description,
                        category: scenario.category,
                        modality: ServiceModality.IN_PERSON,
                        hoursOffered: scenario.hours,
                        status: scenario.status,
                        requesterId: users[authorIdx].id,
                        createdAt,
                    },
                });
                counts.helpRequests++;

                const helperIdxs = [1, 2, 3].map((k) => (authorIdx + k * 4 + 1) % users.length);
                for (const [k, helperIdx] of helperIdxs.entries()) {
                    const isChosen = scenario.exchangeStatus !== undefined && k === 0;
                    await tx.helpOffer.create({
                        data: {
                            requestId: request.id,
                            helperId: users[helperIdx].id,
                            message: k === 0 ? 'Lo domino bien, puedo ayudarte esta semana.' : null,
                            status: isChosen ? HelpOfferStatus.ACCEPTED : HelpOfferStatus.PENDING,
                            createdAt: new Date(createdAt.getTime() + (k + 1) * 3_600_000),
                        },
                    });
                }

                if (scenario.exchangeStatus) {
                    await createExchange({
                        requesterIdx: authorIdx,
                        providerIdx: helperIdxs[0],
                        hours: scenario.hours,
                        title: scenario.title,
                        status: scenario.exchangeStatus,
                        createdDaysAgo: scenario.daysAgo - 1,
                        helpRequestId: request.id,
                    });
                }
            }

            // 5. Saldos y reputación finales (resultado de los asientos anteriores)
            for (const u of users) {
                const ratingCount = u.ratings.length;
                const ratingAvg = ratingCount ? u.ratings.reduce((a, b) => a + b, 0) / ratingCount : 0;
                await tx.user.update({
                    where: { id: u.id },
                    data: {
                        availableHours: u.available,
                        heldHours: u.held,
                        ratingCount,
                        ratingAvg: Number(ratingAvg.toFixed(2)),
                    },
                });
            }

            return { users: users.length, services: services.length, ...counts };
        },
        { timeout: 180_000, maxWait: 20_000 }
    );

    console.log('✅ Datos de demostración insertados:', summary);
}

main()
    .catch((error) => {
        console.error('❌ No se ha insertado nada (la transacción se ha deshecho):', error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
