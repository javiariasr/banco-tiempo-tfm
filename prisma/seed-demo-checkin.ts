/**
 * Datos de demostración del cierre presencial con QR (Hito 6.5).
 *
 * Para enseñar el QR hacen falta dos cuentas con las que se pueda entrar: la de
 * evaluación (admin@gmail.com), que presta el servicio y muestra el QR, y otra
 * que lo recibe y lo escanea. Este script crea:
 *
 * 1. Una cuenta nueva con la que se puede iniciar sesión (registro normal en
 *    Supabase Auth con la clave pública) y un intercambio PRESENCIAL ya
 *    ACEPTADO con la cuenta de evaluación, con sus horas reservadas. Cada
 *    ejecución crea una pareja nueva, porque la demo la consume al confirmar.
 * 2. Solo la primera vez: un intercambio presencial ya COMPLETADO y
 *    «Confirmado en persona», para ver la insignia sin hacer la demo.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA. No borra nada. Los saldos se ajustan de forma relativa
 *   con exactamente los asientos que se insertan, los mismos que genera la
 *   aplicación: se mantiene «emitidas = en circulación + reservadas + fondo».
 * - Atómico: la parte de la base de datos va en una única transacción.
 *
 * Uso:  npm run seed:demo-checkin
 */
import {
    ExchangeStatus,
    NotificationType,
    PrismaClient,
    ServiceModality,
    ServiceStatus,
    TransactionType,
} from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

const prisma = new PrismaClient();
const ADMIN_EMAIL = 'admin@gmail.com';
const DEMO_DOMAIN = 'demo.chronoshare.es';
const PASSWORD = 'presencial123';
const SERVICE_TITLE = 'Paseo guiado por el campus para nuevos estudiantes';

async function main() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.');

    const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL }, select: { id: true, name: true } });
    if (!admin) throw new Error(`No existe el usuario ${ADMIN_EMAIL}.`);

    // Requester sin cuenta de Auth para el intercambio ya completado (usuario demo)
    const demoRequester = await prisma.user.findFirst({
        where: { email: { endsWith: `@${DEMO_DOMAIN}` }, isAnonymized: false, availableHours: { gte: 1 }, NOT: { email: { startsWith: 'borrado-' } } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true },
    });
    if (!demoRequester) throw new Error('No hay usuarios demo con saldo. Ejecuta antes npm run seed:demo.');

    // Cuenta nueva que hará de solicitante en la demo
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
    const email = `presencial-${stamp}@${DEMO_DOMAIN}`;
    const name = `Lucía Prueba ${stamp.slice(8)}`;
    const supabase = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.signUp({ email, password: PASSWORD });
    if (error || !data.user) throw new Error(`No se pudo crear el usuario en Auth: ${error?.message}`);
    const requesterId = data.user.id;

    const created = await prisma.$transaction(async (tx) => {
        // Servicio presencial de la cuenta de evaluación (se reutiliza si ya existe)
        let service = await tx.service.findFirst({
            where: { providerId: admin.id, title: SERVICE_TITLE },
        });
        if (!service) {
            service = await tx.service.create({
                data: {
                    providerId: admin.id,
                    title: SERVICE_TITLE,
                    description:
                        'Te enseño las bibliotecas, los comedores y los atajos del campus en una hora. Quedamos en la entrada principal.',
                    category: 'Otros',
                    hoursCost: 1,
                    modality: ServiceModality.IN_PERSON,
                    status: ServiceStatus.ACTIVE,
                },
            });
        }

        // 1. Solicitante con cuenta: +5 h de bienvenida y 1 h reservada
        await tx.user.create({
            data: {
                id: requesterId,
                email,
                name,
                universityOrArea: 'Comunidad de prueba',
                availableHours: 4,
                heldHours: 1,
                privacyAcceptedAt: new Date(),
            },
        });
        const scheduledAt = new Date();
        scheduledAt.setMinutes(0, 0, 0);
        const accepted = await tx.exchange.create({
            data: {
                serviceId: service.id,
                requesterId,
                providerId: admin.id,
                hoursAmount: 1,
                status: ExchangeStatus.ACCEPTED,
                scheduledAt,
                notes: 'Soy nueva en el campus, ¿nos vemos en la entrada principal?',
            },
        });
        await tx.transaction.createMany({
            data: [
                { userId: requesterId, type: TransactionType.WELCOME_BONUS, amount: 5, description: 'Bono de bienvenida por registro en ChronoShare' },
                { userId: requesterId, exchangeId: accepted.id, type: TransactionType.ESCROW_HOLD, amount: 1, description: `Reserva por solicitud: ${service.title}` },
            ],
        });
        await tx.message.create({
            data: { exchangeId: accepted.id, senderId: admin.id, content: 'Perfecto, a la hora acordada en la entrada principal.' },
        });

        // 2. Solo la primera vez: uno ya completado y confirmado en persona
        const alreadyVerified = await tx.exchange.count({
            where: { providerId: admin.id, inPersonVerifiedAt: { not: null } },
        });
        let verifiedId: string | null = null;
        if (alreadyVerified === 0) {
            const done = new Date(Date.now() - 3 * 24 * 3600_000);
            const verified = await tx.exchange.create({
                data: {
                    serviceId: service.id,
                    requesterId: demoRequester.id,
                    providerId: admin.id,
                    hoursAmount: 1,
                    status: ExchangeStatus.COMPLETED,
                    scheduledAt: done,
                    inPersonVerifiedAt: done,
                    createdAt: new Date(done.getTime() - 2 * 24 * 3600_000),
                },
            });
            await tx.transaction.createMany({
                data: [
                    { userId: demoRequester.id, exchangeId: verified.id, type: TransactionType.ESCROW_HOLD, amount: 1, description: `Reserva por solicitud: ${service.title}` },
                    { userId: demoRequester.id, exchangeId: verified.id, type: TransactionType.EXPENSE, amount: 1, description: `Pago completado por: ${service.title}` },
                    { userId: admin.id, exchangeId: verified.id, type: TransactionType.INCOME, amount: 1, description: `Cobro recibido por: ${service.title}` },
                ],
            });
            // Reserva y pago: el solicitante pierde 1 h disponible; el proveedor gana 1 h
            await tx.user.update({ where: { id: demoRequester.id }, data: { availableHours: { decrement: 1 } } });
            await tx.user.update({ where: { id: admin.id }, data: { availableHours: { increment: 1 } } });
            await tx.notification.create({
                data: {
                    userId: admin.id,
                    type: NotificationType.EXCHANGE_COMPLETED,
                    title: 'Intercambio completado',
                    body: `${demoRequester.name} ha confirmado en persona «${service.title}». Has recibido +1 h.`,
                    link: `/exchanges/${verified.id}`,
                    createdAt: done,
                },
            });
            verifiedId = verified.id;
        }

        return { acceptedId: accepted.id, verifiedId };
    });

    console.log('Demo del cierre presencial con QR:');
    console.log(`  Presta el servicio (muestra el QR): ${ADMIN_EMAIL}`);
    console.log(`  Recibe el servicio (escanea):       ${email} / ${PASSWORD}`);
    console.log(`  Intercambio aceptado:               /exchanges/${created.acceptedId}`);
    if (created.verifiedId) console.log(`  Ya confirmado en persona:           /exchanges/${created.verifiedId}`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
