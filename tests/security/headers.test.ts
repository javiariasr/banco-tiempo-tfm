import { describe, expect, it } from 'vitest';
import nextConfig, { SECURITY_HEADERS } from '../../next.config';

const byName = Object.fromEntries(SECURITY_HEADERS.map((h) => [h.key, h.value]));

describe('Cabeceras de seguridad', () => {
    it('se aplican a todas las rutas', async () => {
        const rules = await nextConfig.headers!();
        expect(rules).toEqual([{ source: '/:path*', headers: SECURITY_HEADERS }]);
        expect(nextConfig.poweredByHeader).toBe(false);
    });

    it('impiden mostrar la web dentro de un marco de otro sitio', () => {
        expect(byName['X-Frame-Options']).toBe('DENY');
        expect(byName['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    });

    it('cierran la base de los enlaces, los plugins y el destino de los formularios', () => {
        const csp = byName['Content-Security-Policy'];
        expect(csp).toContain("base-uri 'self'");
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("form-action 'self'");
    });

    it('no dejan adivinar tipos de archivo ni filtran rutas completas a otros sitios', () => {
        expect(byName['X-Content-Type-Options']).toBe('nosniff');
        expect(byName['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    });

    it('bloquean cámara, micrófono y ubicación, que la aplicación no usa', () => {
        for (const feature of ['camera=()', 'microphone=()', 'geolocation=()']) {
            expect(byName['Permissions-Policy']).toContain(feature);
        }
    });

    it('HSTS solo en producción (en local no hay HTTPS)', () => {
        expect(byName['Strict-Transport-Security']).toBeUndefined();
    });
});
