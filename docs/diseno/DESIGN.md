# ChronoShare — Guía de rediseño

Referencia visual para rediseñar la app ChronoShare (banco de tiempo universitario).
Abre `index.html` en el navegador: incluye el **Marketplace** (portada) y la **ficha de servicio** (pulsa cualquier tarjeta para verla; "Volver" regresa al listado).

## Dirección
Moderno, juvenil, limpio y profesional, tipo startup universitaria (inspirado en Airbnb y Notion). Tarjetas muy claras, jerarquía visual fuerte, bordes muy redondeados, micro-interacciones suaves.

## Tipografía
- Familia única: **Plus Jakarta Sans** (400, 500, 600, 700, 800) desde Google Fonts.
- Títulos: 700–800, tracking ligeramente negativo (`tracking-tight`).
- Cuerpo: 400–500, `leading-relaxed`, nunca menos de 14px.
- Etiquetas de sección: 12px, 700, mayúsculas, `tracking-wider`, color `mute`.

## Colores
| Token | Valor | Uso |
|---|---|---|
| brand | `#2563EB` | Color principal, enlaces, horas disponibles |
| violet | `#7C3AED` | Final del degradado, acentos |
| ink | `#0F172A` | Texto principal, chips de duración |
| mute | `#64748B` | Texto secundario |
| line | `#E9ECF3` | Bordes y separadores |
| canvas | `#F7F8FC` | Fondo de página |
| amber | `#D97706` | Horas reservadas, estado "pausar" |

Degradado principal: `linear-gradient(135deg, #2563EB 0%, #7C3AED 100%)`.
Úsalo solo en: botón "Publicar", logo, hero y precio destacado. Las tarjetas son blancas.

## Forma y sombras
- Radios: tarjetas `rounded-2xl`/`rounded-3xl`, botones `rounded-xl`, chips `rounded-full`.
- Sombra base de tarjeta: `0 1px 2px rgba(15,23,42,.04), 0 8px 24px -12px rgba(15,23,42,.08)`.
- Sombra al hover: `0 2px 4px rgba(15,23,42,.04), 0 24px 48px -20px rgba(37,99,235,.28)`.
- Brillo de CTA: `0 10px 30px -10px rgba(124,58,237,.55)`.

## Micro-interacciones
- Tarjetas: hover sube `-translate-y-0.5` + sombra lift, transición 200–300ms.
- Flecha "Ver" se desplaza a la derecha al hover.
- Entrada escalonada (`rise`: opacidad + translateY 10px, 0.5s).
- Respetar `prefers-reduced-motion`.

## Componentes clave
1. **Navbar** sticky, blanca translúcida con blur. Monedero de tiempo en pastilla (disponibles en azul / reservadas en ámbar). Badges de notificaciones.
2. **Hero** con degradado índigo→violeta, rejilla sutil, saludo, buscador integrado y resumen del monedero de horas.
3. **Tabs** Ofertas / Busco ayuda / Talleres como control segmentado.
4. **Filtros**: chips de categoría (scroll horizontal en móvil), modalidad Online/Presencial, selector de universidad, atajos "Mi universidad" y "Mi campus".
5. **Tarjeta compacta**: chip de duración oscuro, categoría, modalidad, título (2 líneas), descripción (2 líneas), avatar con iniciales + nombre + valoración + universidad, CTA "Ver".
6. **Ficha de servicio**: cabecera con degradado, título grande, chips, descripción, valoraciones; sidebar sticky con coste en horas y acciones (Editar / Pausar si es propio, Solicitar si no), tarjeta del ofertante y servicios relacionados.

## Accesibilidad
- Contraste AA en todos los textos.
- Iconos con `aria-hidden`, botones con etiquetas claras, `aria-current` / `aria-pressed` en tabs y filtros.
- Foco visible en todos los elementos interactivos.

## Stack de los ejemplos
HTML + Tailwind CSS (CDN, config en `<head>`) + iconos Lucide. Todos los tokens están en `tailwind.config` dentro de `index.html`; pásalos a la configuración de Tailwind de tu proyecto.
