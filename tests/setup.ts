import { afterAll, beforeEach, vi } from 'vitest';
import { assertTestDatabaseUrl, TEST_DATABASE_URL, TEST_DB } from './helpers/test-database';

/**
 * Se ejecuta en cada archivo de pruebas, antes que el propio archivo.
 *
 * - Sesión de Supabase simulada: cada prueba elige quién está conectado (helpers/session).
 * - Funciones de Next.js que solo existen durante una petición (revalidatePath, after).
 * - Base vacía al empezar cada prueba, tras comprobar que es la local de pruebas.
 */
// Antes de cargar Prisma: siempre la base local de pruebas, aunque haya otra en el entorno
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.DIRECT_URL = TEST_DATABASE_URL;
assertTestDatabaseUrl(process.env.DATABASE_URL);

vi.mock('@/utils/supabase/server', async () => (await import('./helpers/session')).supabaseServerMock);

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    updateTag: vi.fn(),
    refresh: vi.fn(),
}));

vi.mock('next/server', async (importOriginal) => {
    const original = await importOriginal<typeof import('next/server')>();
    const { afterCallbacks } = await import('./helpers/after');
    // after() guarda la tarea: la prueba decide si la ejecuta (runAfterCallbacks)
    return { ...original, after: (task: () => unknown) => afterCallbacks.push(task), connection: async () => {} };
});

const { prisma } = await import('@/lib/prisma');
const { resetDatabase } = await import('./helpers/db');
const { actAs, resetAuthAccounts } = await import('./helpers/session');
const { afterCallbacks } = await import('./helpers/after');

// Comprobación definitiva: a qué base se ha conectado Prisma de verdad
const [{ db, port }] = await prisma.$queryRaw<{ db: string; port: number }[]>`
    SELECT current_database() AS db, inet_server_port() AS port`;
if (db !== TEST_DB.database) throw new Error(`Pruebas detenidas: Prisma está conectado a «${db}» (puerto ${port}).`);

beforeEach(async () => {
    actAs(null);
    resetAuthAccounts();
    afterCallbacks.length = 0;
    await resetDatabase();
});

afterAll(async () => {
    await prisma.$disconnect();
});
