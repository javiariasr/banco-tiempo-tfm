import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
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
