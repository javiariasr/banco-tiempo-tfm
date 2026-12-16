import type { NextConfig } from "next";
import path from "path";

/**
 * Cabeceras de seguridad (Hito 11) para todas las respuestas.
 * - La CSP no restringe scripts ni estilos: Next.js los inserta en línea y
 *   exigir nonces obligaría a renderizar cada página por petición. Cubre lo
 *   que sí aplica: nadie puede mostrar ChronoShare en un marco (clickjacking),
 *   ni cambiar la base de los enlaces, ni enviar formularios a otro sitio.
 * - Ninguna pantalla usa cámara, micrófono ni ubicación: el QR del cierre
 *   presencial se lee con la cámara del propio móvil, fuera de la web.
 * - HSTS solo en producción, donde siempre hay HTTPS.
 */
export const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  /* opciones de configuración aquí */
  // Solo afecta a `next dev`: permite probar la app desde el móvil en la red
  // local (http://192.168.x.x:3000). Sin esto, el servidor de desarrollo
  // bloquea el JavaScript con un 403 y nada interactivo funciona en el móvil.
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: path.resolve(typeof __dirname !== "undefined" ? __dirname : process.cwd()),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
