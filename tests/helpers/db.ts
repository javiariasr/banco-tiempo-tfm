import { prisma } from '@/lib/prisma';
import { assertTestDatabaseUrl, TEST_DB } from './test-database';

/**
 * Vacía todas las tablas de la base de pruebas. Antes vuelve a comprobar la
 * dirección y el nombre real de la base: es la única operación que borra.
 */
export async function resetDatabase(): Promise<void> {
    assertTestDatabaseUrl(process.env.DATABASE_URL);
    const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    if (db !== TEST_DB.database) throw new Error(`resetDatabase: base inesperada «${db}».`);

    const tables = await prisma.$queryRaw<{ tablename: string }[]>`
        SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
    if (tables.length === 0) return;
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
