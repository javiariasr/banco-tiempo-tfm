import type { MetadataRoute } from 'next';

/** Nombre, color e iconos al guardar ChronoShare en la pantalla de inicio */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'ChronoShare — Banco de Tiempo Universitario',
        short_name: 'ChronoShare',
        lang: 'es',
        start_url: '/',
        display: 'browser',
        background_color: '#f8f9fd',
        theme_color: '#ffffff',
        icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
    };
}
