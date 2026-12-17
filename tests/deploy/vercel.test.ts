import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Hito 12: las tareas programadas de vercel.json apuntan a rutas que existen
 * y aceptan GET, que es lo que usa Vercel Cron. El plan gratuito de Vercel
 * solo admite tareas diarias como mucho: ninguna puede ser más frecuente.
 */
type Cron = { path: string; schedule: string };
const root = join(__dirname, '..', '..');
const { crons } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as { crons: Cron[] };

describe('Tareas programadas de Vercel', () => {
    it('están las dos: recordatorio de solicitudes y resumen semanal de Telegram', () => {
        expect(crons.map((c) => c.path).sort()).toEqual([
            '/api/cron/remind-pending-exchanges',
            '/api/cron/telegram-weekly-digest',
        ]);
    });

    it.each(crons)('$path existe y acepta GET', async ({ path }) => {
        const file = join(root, 'src', 'app', path, 'route.ts');
        expect(existsSync(file)).toBe(true);
        const route = await import(file);
        expect(typeof route.GET).toBe('function');
    });

    it.each(crons)('$path se ejecuta como mucho una vez al día', ({ schedule }) => {
        const [minute, hour] = schedule.split(' ');
        expect(minute).toMatch(/^\d+$/);
        expect(hour).toMatch(/^\d+$/);
    });

    it('sin la cabecera del secreto, las rutas programadas no hacen nada', async () => {
        for (const { path } of crons) {
            const { GET } = await import(join(root, 'src', 'app', path, 'route.ts'));
            const response: Response = await GET(new Request(`http://localhost${path}`));
            expect(response.status).toBe(401);
        }
    });
});
