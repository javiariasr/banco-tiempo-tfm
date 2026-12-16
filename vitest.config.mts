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
        // Vitest no lee .env: ninguna clave real llega a las pruebas. La dirección de la
        // base la fija tests/setup.ts, junto a su protección
        env: {
            NODE_ENV: 'test',
            TELEGRAM_BOT_TOKEN: '',
            TELEGRAM_WEBHOOK_SECRET: 'secreto-de-pruebas',
            GEMINI_API_KEY: '',
            CRON_SECRET: 'cron-de-pruebas',
            NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1',
            NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sin-clave',
            SUPABASE_SECRET_KEY: '',
            NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
        },
    },
});
