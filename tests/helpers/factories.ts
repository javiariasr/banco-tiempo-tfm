import { randomUUID } from 'node:crypto';
import { ServiceModality, ServiceStatus, TransactionType, UserRole, type Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Datos de prueba. Igual que en el registro de la aplicación, cada cuenta nace
 * con su bono de bienvenida anotado en el libro mayor, así que las cuentas
 * cuadran desde el principio.
 */
let seq = 0;
const next = () => ++seq;

export async function createUser(
    overrides: { hours?: number; name?: string; role?: UserRole } & Partial<Prisma.UserUncheckedCreateInput> = {}
) {
    const { hours = 5, name, role = UserRole.USER, ...rest } = overrides;
    const n = next();
    const id = randomUUID();
    return prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
            data: {
                id,
                email: `persona${n}@pruebas.test`,
                name: name ?? `Persona ${n}`,
                role,
                availableHours: hours,
                privacyAcceptedAt: new Date(),
                ...rest,
            },
        });
        if (hours > 0) {
            await tx.transaction.create({
                data: { userId: id, amount: hours, type: TransactionType.WELCOME_BONUS, description: 'Bono de bienvenida (prueba)' },
            });
        }
        return user;
    });
}

export async function createService(
    provider: { id: string },
    overrides: Partial<Prisma.ServiceUncheckedCreateInput> = {}
) {
    const n = next();
    return prisma.service.create({
        data: {
            title: `Servicio de prueba ${n}`,
            description: 'Descripción del servicio de prueba con detalle suficiente.',
            category: 'Académico',
            hoursCost: 1,
            modality: ServiceModality.ONLINE,
            status: ServiceStatus.ACTIVE,
            providerId: provider.id,
            ...overrides,
        },
    });
}
