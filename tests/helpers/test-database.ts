/**
 * Base de datos de las pruebas (Hito 9): un PostgreSQL 17 en Docker, en la
 * propia máquina, que se crea al empezar y se destruye al terminar. Nunca la
 * base de Supabase, que tiene los datos de demostración.
 */
export const TEST_DB = {
    container: 'chronoshare-test-db',
    image: 'postgres:17-alpine',
    host: '127.0.0.1',
    port: 54329,
    database: 'chronoshare_test',
    user: 'postgres',
    password: 'chronoshare_test',
} as const;

export const TEST_DATABASE_URL = `postgresql://${TEST_DB.user}:${TEST_DB.password}@${TEST_DB.host}:${TEST_DB.port}/${TEST_DB.database}`;

/**
 * Protección: lanza un error si la dirección no es exactamente la de la base
 * local de pruebas. Se comprueba antes de crear el esquema y antes de vaciar
 * las tablas, para que un .env mal copiado no pueda tocar Supabase.
 */
export function assertTestDatabaseUrl(url: string | undefined): void {
    let parsed: URL;
    try {
        parsed = new URL(url ?? '');
    } catch {
        throw new Error('Pruebas detenidas: DATABASE_URL no es una dirección válida.');
    }
    const ok =
        ['127.0.0.1', 'localhost'].includes(parsed.hostname) &&
        parsed.port === String(TEST_DB.port) &&
        parsed.pathname === `/${TEST_DB.database}`;
    if (!ok) {
        throw new Error(
            `Pruebas detenidas: DATABASE_URL no apunta a la base local de pruebas (${TEST_DB.host}:${TEST_DB.port}/${TEST_DB.database}).`
        );
    }
}
