# Plan del Hito 8 — Rediseño visual y nueva identidad

**Estado:** ✅ Aprobado y completado el 14 de diciembre de 2026 (opciones recomendadas en las tres decisiones). Resultado en [`docs/HITO8.md`](../HITO8.md).  
**Rama base:** `dev` (tras `v0.7.0-hito7`). `main` no se toca.  
**Referencias:** [`docs/diseno/`](../diseno/): guía (`DESIGN.md`), maqueta (`maqueta.html`) y logo original.

## 1. Objetivo

Aplicar el nuevo logo y el nuevo diseño a **toda** la aplicación, sin perder funciones ni lo conseguido en accesibilidad y uso en móvil (hitos 4 y 5).

**No cambia:** la base de datos, las reglas de negocio, las direcciones de las páginas ni los textos legales. Es un hito de interfaz.

| Portada (maqueta) | Ficha de servicio (maqueta) |
| :---: | :---: |
| ![Portada](../diseno/capturas/portada-escritorio.png) | ![Ficha](../diseno/capturas/ficha-escritorio.png) |

## 2. Punto de partida

- El color actual (índigo) aparece **338 veces en 64 archivos**. Se sustituirá por nombres de color comunes (`brand`, `violet`, `ink`…) para que un cambio futuro se haga en un solo sitio.
- La aplicación se ve hoy en **Arial**: se carga otra fuente (Geist), pero los estilos generales no la usan.
- El logo actual es el emoji ⏳, que cambia según el dispositivo.
- La maqueta cubre **dos pantallas** (portada y ficha de servicio). Las demás se diseñarán con las mismas piezas.

## 3. Ajustes necesarios sobre la maqueta

Detectados al abrirla a 390 y 1440 px y al calcular los contrastes. El mínimo AA para texto normal es 4,5.

| Problema en la maqueta | Medida | Propuesta |
| :--- | :--- | :--- |
| Texto ámbar sobre blanco («2 h reservadas», «Pausar anuncio») | 3,19 | Ámbar más oscuro, `#B45309` (5,02). `#D97706` solo en iconos y puntos |
| Texto blanco translúcido en la cabecera con degradado | 3,3 – 4,6 | Blanco o casi blanco |
| Etiquetas translúcidas de la cabecera | 3,98 en la zona azul | Fondo más oscuro |
| Texto gris pequeño sobre el fondo de página | 4,48 | Gris un punto más oscuro en ese caso |
| En móvil, la cabecera corta por la derecha el botón «Buscar» y el monedero | — | Corregir el ancho |
| En móvil, la cabecera ocupa más de una pantalla y el catálogo queda muy abajo | — | Versión compacta: título corto, buscador y saldo en una línea |
| No incluye la barra inferior del móvil ni las funciones del Hito 7 (filtro «Disponibles hoy», recomendaciones y cadena) | — | Se mantienen, con el estilo nuevo |
| Muestra datos que no existen («Suele responder en ~2 h», «Visible en tu red UCLM», «31 servicios activos esta semana») | — | Solo datos reales; lo demás se quita |
| Carga la fuente desde Google | — | Servirla desde la propia aplicación: más rápida, y el navegador no conecta con Google |

**El logo.** Se lee bien desde 32 px, pero a 16 px (pestaña del navegador) se emborrona. Para ese tamaño se hará una versión simplificada con solo el reloj de arena. El archivo original se conserva; el de la web se recorta y se limpia de metadatos (de 29 a 16 KB).

## 4. Decisiones que hay que tomar

La guía y la maqueta se contradicen en dos puntos, y hay una tercera cuestión de alcance.

| # | Pregunta | Recomendación |
| :---: | :--- | :--- |
| 1 | **Etiqueta de duración:** la guía la pide oscura; la maqueta usa el degradado. | **Oscura.** Con doce tarjetas en pantalla, el degradado en todas resta fuerza al botón principal. |
| 2 | **Coste y acciones de la ficha:** la guía los pone en una columna lateral fija; la maqueta, en la cabecera. | **Como la maqueta**, y en móvil se mantiene la barra fija «Solicitar». |
| 3 | **Alcance:** ¿toda la aplicación o solo las dos pantallas de la maqueta? | **Toda.** Si no, convivirían dos estilos. |

## 5. Bloques de trabajo

Ramas `feat/hito8-…` encadenadas; se fusionan en `dev` al cerrar el hito. Cada bloque se enseña con capturas en móvil y escritorio antes de pasar al siguiente.

| Bloque | Contenido |
| :--- | :--- |
| **8.1 Base e identidad** | Colores, fuente Plus Jakarta Sans, sombras y radios. Logo en la web, iconos de pestaña y de móvil, e imagen al compartir un enlace. Piezas comunes: botón, etiqueta, tarjeta y avatar. |
| **8.2 Navegación** | Barra superior con el monedero de tiempo, menú, campana, barra inferior del móvil y pie de página. |
| **8.3 Portada** | Cabecera con buscador y saldo, pestañas, filtros, tarjetas, recomendaciones y cadena. Portada para visitantes. |
| **8.4 Fichas** | Servicio, petición de ayuda, taller y perfil público. Servicios relacionados, con datos reales. |
| **8.5 Zona personal** | Mis intercambios, detalle con chat y propuestas de horario, perfil, Telegram e historial. |
| **8.6 Resto de pantallas** | Acceso, bienvenida, formularios de publicación, impacto, administración, verificación, textos legales, errores y PDF del pasaporte. |
| **8.7 Cierre** | Mediciones, `docs/HITO8.md`, README y etiqueta `v0.8.0-hito8`. |

## 6. Criterios de aceptación

- `npm run check:mobile` sin errores a 320, 360, 390 y 768 px.
- Medición de accesibilidad (`npm run audit:ux`) sin más fallos que en la auditoría v2, y contraste AA en todos los textos.
- Lighthouse (`npm run lighthouse`) sin empeorar respecto a la v2.
- Nada depende solo del *hover*, y las animaciones se desactivan si la persona lo tiene configurado así.
- Ninguna función de los hitos 1 a 7 desaparece.
- No queda ningún uso del color antiguo ni del emoji ⏳ en la interfaz.

Las auditorías v1 y v2 no se modifican: los resultados nuevos se guardan como **v3**.

## 7. Riesgos

- **Cambio amplio:** toca casi todas las pantallas. Se reduce empezando por las piezas comunes y revisando bloque a bloque.
- **Velocidad de la portada:** la cabecera nueva pesa más. El título seguirá en el HTML inicial, sin animación de entrada.
- **Capturas de hitos anteriores:** mostrarán el diseño antiguo. Se conservan como registro de la evolución.
