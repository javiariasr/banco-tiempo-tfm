import { execFileSync, spawnSync } from 'node:child_process';
import { assertTestDatabaseUrl, TEST_DATABASE_URL, TEST_DB } from './helpers/test-database';

/**
 * Antes de todas las pruebas: arranca PostgreSQL en Docker (datos en memoria,
 * sin volumen) y le aplica el esquema de Prisma. Al terminar, lo elimina.
 * Solo toca el contenedor con su nombre propio.
 */
const docker = (...args: string[]) => spawnSync('docker', args, { encoding: 'utf8' });

function removeContainer() {
    docker('rm', '--force', '--volumes', TEST_DB.container);
}

export default async function setup() {
    assertTestDatabaseUrl(TEST_DATABASE_URL);

    if (docker('info').status !== 0) {
        throw new Error('Las pruebas necesitan Docker en marcha (docker info ha fallado).');
    }

    // Un contenedor de una ejecución anterior interrumpida se sustituye
    removeContainer();
    const run = docker(
        'run', '--detach', '--name', TEST_DB.container,
        '--publish', `${TEST_DB.host}:${TEST_DB.port}:5432`,
        '--tmpfs', '/var/lib/postgresql/data',
        '--env', `POSTGRES_USER=${TEST_DB.user}`,
        '--env', `POSTGRES_PASSWORD=${TEST_DB.password}`,
        '--env', `POSTGRES_DB=${TEST_DB.database}`,
        TEST_DB.image,
        // Sin escrituras seguras a disco: es una base desechable y así va más rápida
        '-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off'
    );
    if (run.status !== 0) throw new Error(`No se pudo arrancar PostgreSQL de pruebas: ${run.stderr}`);

    // pg_isready responde antes de que termine el arranque inicial: se espera a una consulta real
    const deadline = Date.now() + 60_000;
    for (;;) {
        const probe = docker('exec', TEST_DB.container, 'psql', '-U', TEST_DB.user, '-d', TEST_DB.database, '-tAc', 'SELECT 1');
        if (probe.status === 0 && probe.stdout.trim() === '1') break;
        if (Date.now() > deadline) {
            removeContainer();
            throw new Error('PostgreSQL de pruebas no ha respondido en 60 segundos.');
        }
        await new Promise((r) => setTimeout(r, 300));
    }

    // Mismo esquema que la aplicación. Las variables explícitas tienen prioridad sobre .env
    execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate'], {
        stdio: 'pipe',
        env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL },
    });

    return () => removeContainer();
}
