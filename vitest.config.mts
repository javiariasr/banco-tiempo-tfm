import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Pruebas automáticas (Hito 9). Ver tests/global-setup.ts: base de datos
 * PostgreSQL propia en Docker, nunca la de Supabase.
 */
export default defineConfig({
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        globalSetup: ['tests/global-setup.ts'],
        setupFiles: ['tests/setup.ts'],
        // Todos los archivos comparten la misma base: se ejecutan de uno en uno
        fileParallelism: false,
        testTimeout: 20_000,
        hookTimeout: 90_000,
        // `npm run test:coverage`: la lógica de servidor que cubren estas pruebas
        // (src/lib, acciones y rutas de API), contando también los archivos que
        // ninguna prueba carga. Las páginas y los componentes no se miden aquí.
        coverage: {
            provider: 'v8',
            include: [
                'src/lib/**/*.ts',
                'src/app/**/actions.ts',
                'src/app/**/*-actions.ts',
                'src/app/api/**/route.ts',
            ],
            reporter: ['text-summary', 'text', 'html', 'json-summary'],
            reportsDirectory: 'coverage',
        },
        // Prisma carga .env al arrancar, pero nunca sobrescribe una variable que ya
        // existe: por eso aquí se fijan TODAS las que hay en .env, para que ninguna
        // clave real llegue a las pruebas. La dirección de la base la fija
        // tests/setup.ts, junto a su protección
        env: {
            NODE_ENV: 'test',
            TELEGRAM_BOT_TOKEN: '',
            TELEGRAM_WEBHOOK_SECRET: 'secreto-de-pruebas',
            GEMINI_API_KEY: '',
            CRON_SECRET: 'cron-de-pruebas',
            NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1',
            NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sin-clave',
            SUPABASE_SECRET_KEY: '',
            SUPABASE_SERVICE_ROLE_KEY: '',
            NEXT_PUBLIC_TELEGRAM_BOT_USERNAME: '',
            NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
        },
    },
});
