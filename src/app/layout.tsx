import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// next/font descarga la fuente al compilar y la sirve la propia aplicación: el
// navegador no se conecta a Google.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const title = "ChronoShare — Banco de Tiempo Universitario";
const description =
  "Intercambia tu tiempo y tus habilidades con la comunidad universitaria: una hora de ayuda vale una hora.";

export const metadata: Metadata = {
  // Dirección absoluta de la imagen que se ve al compartir un enlace
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, siteName: "ChronoShare", locale: "es_ES", type: "website" },
};

// viewportFit: 'cover' permite respetar la zona de la barra de gestos del iPhone
// (env(safe-area-inset-bottom)) en la barra de navegación inferior.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${jakarta.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* WCAG 2.4.1: con teclado, saltar la barra de navegación (Hito 5, G-09) */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-brand-700 focus:shadow-lg"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
