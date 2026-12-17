/**
 * Cuenta de prueba desechable para «Borrar mi cuenta» (Hito 6.4).
 *
 * Probar el borrado con una cuenta real o con la de evaluación la destruiría,
 * así que este script crea, en cada ejecución, una cuenta nueva con la que se
 * puede iniciar sesión y algo de actividad para comprobar qué se anonimiza:
 * un servicio publicado, un intercambio completado con un usuario demo (con
 * sus asientos), un mensaje, una reseña escrita y la notificación que recibió
 * la otra parte con su nombre.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra ni modifica nada que ya exista, salvo los saldos del
 *   usuario demo que hace de proveedor (+1 h), con exactamente los asientos que
 *   se insertan: se mantiene «emitidas = en circulación + reservadas + fondo».
 * - Atómico: la parte de la base de datos va en una única transacción.
 * - No es idempotente a propósito: cada ejecución da una cuenta nueva, porque
 *   la prueba la consume.
 *
 * La cuenta se registra en Supabase Auth como un registro normal (clave
 * pública), así que no necesita la clave de servicio.
 *
 * Uso:  npm run seed:demo-borrado
 */
import { ExchangeStatus, NotificationType, PrismaClient, ServiceModality, ServiceStatus, TransactionType } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

const prisma = new PrismaClient();
const DEMO_DOMAIN = 'demo.chronoshare.es';
const PASSWORD = 'borrar123';

async function main() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.');

    // Proveedor: un usuario demo con un servicio activo de 1 h
    const service = await prisma.service.findFirst({
        where: { status: ServiceStatus.ACTIVE, hoursCost: 1, provider: { email: { endsWith: `@${DEMO_DOMAIN}` } } },
        include: { provider: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
    });
    if (!service) throw new Error('No hay servicios demo de 1 h. Ejecuta antes npm run seed:demo.');

    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
    const email = `borrado-${stamp}@${DEMO_DOMAIN}`;
    const name = `Prueba Borrado ${stamp.slice(8)}`;

    const supabase = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.signUp({ email, password: PASSWORD });
    if (error || !data.user) throw new Error(`No se pudo crear el usuario en Auth: ${error?.message}`);
    const userId = data.user.id;

    await prisma.$transaction(async (tx) => {
        // Cuenta y bono de bienvenida (+5 h)
        await tx.user.create({
            data: {
                id: userId,
                email,
                name,
                bio: 'Cuenta de prueba para comprobar el borrado de cuenta (Hito 6.4).',
                universityOrArea: 'Asociación Vecinal de Prueba',
                availableHours: 5,
                privacyAcceptedAt: new Date(),
            },
        });
        await tx.transaction.create({
            data: { userId, amount: 5, type: TransactionType.WELCOME_BONUS, description: 'Bono de bienvenida por registro en ChronoShare' },
        });

        // Un servicio propio, para ver que deja de estar en el catálogo
        await tx.service.create({
            data: {
                providerId: userId,
                title: 'Paseos en bici por el barrio (prueba de borrado)',
                description: 'Servicio de la cuenta de prueba: al borrar la cuenta deja de verse.',
                category: 'Otros',
                hoursCost: 1,
                modality: ServiceModality.IN_PERSON,
            },
        });

        // Intercambio completado: reserva (−1 h disponible, +1 h reservada) y pago
        const exchange = await tx.exchange.create({
            data: {
                serviceId: service.id,
                requesterId: userId,
                providerId: service.providerId,
                hoursAmount: 1,
                status: ExchangeStatus.COMPLETED,
                notes: 'Hola, me vendría bien esta semana (nota de prueba).',
            },
        });
        await tx.transaction.createMany({
            data: [
                { userId, exchangeId: exchange.id, type: TransactionType.ESCROW_HOLD, amount: 1, description: `Reserva por solicitud: ${service.title}` },
                { userId, exchangeId: exchange.id, type: TransactionType.EXPENSE, amount: 1, description: `Pago completado por: ${service.title}` },
                { userId: service.providerId, exchangeId: exchange.id, type: TransactionType.INCOME, amount: 1, description: `Cobro recibido por: ${service.title}` },
            ],
        });
        // Saldo final del solicitante: 5 − 1 = 4 disponibles y 0 reservadas
        await tx.user.update({ where: { id: userId }, data: { availableHours: { decrement: 1 } } });
        await tx.user.update({ where: { id: service.providerId }, data: { availableHours: { increment: 1 } } });

        await tx.message.create({
            data: { exchangeId: exchange.id, senderId: userId, content: '¡Gracias! Nos vemos el jueves en la biblioteca.' },
        });
        await tx.review.create({
            data: { exchangeId: exchange.id, authorId: userId, targetId: service.providerId, rating: 5, comment: 'Muy amable y puntual (reseña de prueba que se conserva).' },
        });
        await tx.notification.create({
            data: {
                userId: service.providerId,
                type: NotificationType.EXCHANGE_COMPLETED,
                title: 'Intercambio completado',
                body: `${name} ha confirmado «${service.title}». Has recibido +1 h.`,
                link: `/exchanges/${exchange.id}`,
            },
        });
        await tx.notification.create({
            data: {
                userId,
                type: NotificationType.NEW_REVIEW,
                title: 'Notificación propia de prueba',
                body: 'Se borrará al borrar la cuenta.',
            },
        });

        // Valoración del proveedor recalculada con la nueva reseña
        const agg = await tx.review.aggregate({ where: { targetId: service.providerId }, _avg: { rating: true }, _count: true });
        await tx.user.update({
            where: { id: service.providerId },
            data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
        });
    });

    console.log('Cuenta de prueba creada para «Borrar mi cuenta»:');
    console.log(`  Correo:      ${email}`);
    console.log(`  Contraseña:  ${PASSWORD}`);
    console.log(`  Proveedor:   ${service.provider.name} («${service.title}»)`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
