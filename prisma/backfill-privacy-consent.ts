/**
 * Consentimiento de privacidad para las cuentas existentes (Hito 6.4).
 *
 * Todas las cuentas creadas antes del Hito 6 son de prueba o de demostración,
 * así que, por decisión del proyecto, se les marca la aceptación de la Política
 * de Privacidad y de las Condiciones de Uso. Las cuentas nuevas la aceptan al
 * registrarse (casilla obligatoria) o en su primer acceso con Google.
 *
 * REGLAS DE SEGURIDAD DE ESTE SCRIPT
 * - Solo actualiza `privacyAcceptedAt` donde está vacío. No borra nada.
 * - Idempotente: una segunda ejecución no cambia nada.
 *
 * Uso:  npx tsx prisma/backfill-privacy-consent.ts
 *       DRY_RUN=1 npx tsx prisma/backfill-privacy-consent.ts   (solo cuenta)
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const where = { privacyAcceptedAt: null, isAnonymized: false };
    const pending = await prisma.user.count({ where });

    if (process.env.DRY_RUN) {
        console.log(`[DRY_RUN] Cuentas sin consentimiento registrado: ${pending}`);
        return;
    }

    const { count } = await prisma.user.updateMany({
        where,
        data: { privacyAcceptedAt: new Date() },
    });
    console.log(`Consentimiento registrado en ${count} cuentas existentes (de prueba).`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
