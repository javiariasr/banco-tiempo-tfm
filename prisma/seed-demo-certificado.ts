/**
 * Pasaporte de Competencias de demostración (Hito 6.2).
 *
 * Emite un certificado para la cuenta de evaluación (admin@gmail.com) con su
 * actividad real, igual que el botón «Emitir mi certificado» de Mi Perfil, para
 * poder enseñar el PDF y la página pública /verify/[código] sin pasos previos.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - SOLO INSERTA un certificado. No borra ni modifica nada.
 * - Idempotente: si la cuenta ya tiene un certificado, no hace nada.
 *
 * Uso:  npm run seed:demo-certificado
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { computeCertificateSnapshot, generateVerificationCode } from '../src/lib/certificates';

const ADMIN_EMAIL = 'admin@gmail.com';

async function main() {
    const admin = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL }, select: { id: true } });
    if (!admin) throw new Error(`No existe el usuario ${ADMIN_EMAIL}.`);

    const existing = await prisma.competencyCertificate.findFirst({ where: { userId: admin.id } });
    if (existing) {
        console.log(`La cuenta de evaluación ya tiene un certificado: /verify/${existing.verificationCode}`);
        return;
    }

    const snapshot = await computeCertificateSnapshot(admin.id);
    if (!snapshot || snapshot.totalHoursProvided <= 0) {
        throw new Error('La cuenta de evaluación no tiene horas de ayuda cobradas. Ejecuta antes npm run seed:demo-admin.');
    }

    const certificate = await prisma.competencyCertificate.create({
        data: {
            ...snapshot,
            categoryBreakdown: snapshot.categoryBreakdown as unknown as Prisma.InputJsonValue,
            verificationCode: generateVerificationCode(),
            userId: admin.id,
        },
    });
    console.log('Certificado de demostración emitido:');
    console.log(`  Código:        ${certificate.verificationCode}`);
    console.log(`  Verificación:  /verify/${certificate.verificationCode}`);
    console.log(`  Horas:         ${certificate.totalHoursProvided} en ${certificate.totalExchangesCount} intercambios y ${certificate.totalWorkshopsCount} talleres`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
