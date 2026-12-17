import { prisma } from '@/lib/prisma';

/**
 * ¿Es una cuenta borrada por su titular? (Hito 6.4). Las cuentas borradas se
 * anonimizan en lugar de eliminarse, para no romper el libro mayor, y no se
 * puede volver a entrar con ellas aunque el usuario siguiera existiendo en Auth.
 */
export async function isAnonymizedAccount(userId: string | undefined): Promise<boolean> {
    if (!userId) return false;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAnonymized: true } });
    return user?.isAnonymized === true;
}
