# Documentación Técnica — Hito 8: Rediseño Visual y Nueva Identidad

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Ramas de trabajo:** `feat/hito8-base-identidad` → `feat/hito8-navegacion` → `feat/hito8-portada` → `feat/hito8-fichas` → `feat/hito8-zona-personal` → `feat/hito8-resto` (encadenadas)  
**Etiqueta de versión:** `v0.8.0-hito8` (en `dev`)  
**Estado:** ✅ Completado.

---

## 1. Resumen Ejecutivo

El Hito 8 aplica un logo y un diseño nuevos a **toda** la aplicación. Parte de una guía, una maqueta y un logo, que se conservan en [`docs/diseno/`](./diseno/), y del plan [`PLAN_HITO_8.md`](./planificacion/PLAN_HITO_8.md).

Es un hito de interfaz: no cambian la base de datos, las reglas de negocio, las direcciones de las páginas ni las dependencias.

| Bloque | Contenido | Estado |
| :--- | :--- | :---: |
| **8.1** | Identidad: logo, colores, tipografía y piezas comunes | ✅ |
| **8.2** | Navegación: barra, menú de cuenta, campana y pie | ✅ |
| **8.3** | Portada: buscador, monedero, tarjetas y filtros | ✅ |
| **8.4** | Fichas de servicio, petición, taller y perfil público | ✅ |
| **8.5** | Zona personal: intercambios, sala y perfil | ✅ |
| **8.6** | Acceso, formularios, impacto, administración, textos legales, errores y PDF | ✅ |
| **8.7** | Mediciones v3, documentación y cierre | ✅ |

![Inicio con sesión](./img/hito8/escritorio-inicio.png)

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Alcance | Toda la aplicación, aunque la maqueta solo cubría dos pantallas: así no conviven dos estilos. |
| Etiqueta de duración | Oscura. Con doce tarjetas en pantalla, el degradado en todas restaría fuerza al botón principal. |
| Coste y acciones de una ficha | En la cabecera, como en la maqueta. En móvil se mantiene la barra fija «Solicitar». |
| Degradado de la marca | Solo en el logo, las cabeceras, la acción principal y el precio destacado. |
| Datos de la maqueta que no existen | Fuera («Suele responder en ~2 h»…). Solo se muestran datos reales. |
| Tipografía | Plus Jakarta Sans, servida por la propia aplicación: el navegador no conecta con Google. |
| Contraste | Los colores de la maqueta que no llegaban al mínimo AA se oscurecieron. |

---

## 3. Piezas comunes

Antes, el color principal aparecía 338 veces en 64 archivos. Ahora los colores tienen nombre (`brand`, `ink`, `line`, `canvas`) y se definen una sola vez, en `src/app/globals.css`.

| Pieza | Uso |
| :--- | :--- |
| `ui/button.ts` (`buttonClass`) | Estilo único de los botones: principal, secundario, discreto, confirmar y peligro. |
| `ui/Chip`, `ui/Avatar`, `ui/Rating`, `BadgeMark` | Etiquetas, iniciales, valoración e insignias. |
| `PageHero`, `DetailHero`, `HeroBackLink` | Cabeceras de página y de ficha. |
| `StatTile`, `HoursRing`, `MyBalance` | Cifras, monedero y saldo. |
| `PersonCard`, `ReviewItem`, `RelatedServices` | Autor, reseñas y servicios relacionados de las fichas. |
| `Logo`, `lib/category-icons.ts` | Marca e iconos de categoría. |

Los iconos son SVG de `lucide-react`. Ya no quedan emojis en la interfaz, que cambiaban de aspecto según el dispositivo.

---

## 4. Pantallas

| Inicio | Ficha de servicio | Mis intercambios |
| :---: | :---: | :---: |
| ![Inicio](./img/hito8/movil-inicio.png) | ![Ficha](./img/hito8/movil-ficha.png) | ![Mis intercambios](./img/hito8/movil-intercambios.png) |

| Mi perfil | Impacto | Acceso |
| :---: | :---: | :---: |
| ![Mi perfil](./img/hito8/movil-perfil.png) | ![Impacto](./img/hito8/movil-impacto.png) | ![Acceso](./img/hito8/movil-acceso.png) |

![Ficha de servicio](./img/hito8/escritorio-ficha.png)

![Publicar un servicio](./img/hito8/escritorio-publicar.png)

**Cabeceras estáticas.** El título de cada página va en el HTML inicial y se pinta al momento; lo que depende de la base de datos llega después, en huecos reservados.

**Pasaporte de Competencias.** El PDF lleva el logo y los colores nuevos. `pdf-lib` no dibuja degradados: el símbolo va como PNG dentro del código (`src/lib/certificate-logo.ts`) y la franja superior se pinta a tramos. Los pasaportes ya emitidos conservan su código y sus datos, y se descargan con el diseño nuevo.

<img src="./img/hito8/pasaporte.png" alt="Pasaporte de Competencias con datos de ejemplo" width="420">

---

## 5. Problemas encontrados y corregidos

| Problema | Solución |
| :--- | :--- |
| El inicio saltaba al cargar (CLS de 0,48 en móvil) porque las recomendaciones del Hito 7 llegaban después del catálogo | Las dos secciones comparten esqueleto y aparecen a la vez: CLS 0 |
| Las fechas del extracto de horas usaban la zona horaria del servidor | Hora de Madrid, como en el resto |
| En la ficha, el botón «Solicitar» salía dos veces en móvil | La barra fija se oculta mientras se ve el botón de la cabecera |
| El acceso se desplazaba al cargar el formulario | La columna de la marca queda fija arriba |

---

## 6. Validación técnica

Comprobaciones del 14 de diciembre de 2026 sobre el build de producción. Detalle en la [auditoría v3](./UX_UI_AUDIT_v3.md).

| Criterio del plan | Resultado |
| :--- | :--- |
| Móvil (`check:mobile`) | ✅ 108 comprobaciones sin errores y 6 avisos de zona táctil pequeña |
| Accesibilidad (`audit:ux`, 48 vistas) | ✅ 0 fallos de contraste, etiquetas, nombres y foco |
| Lighthouse sin empeorar respecto a la v2 | 🟨 Accesibilidad 100 en todo. En móvil mejoran 7 de 8 páginas; Mi perfil baja de 82 a 79, dentro de la variación entre pasadas. En escritorio, 99 o 100 |
| Sin color antiguo ni emoji ⏳ | ✅ |
| Libro mayor | ✅ 35 cuentas y 307 asientos, sin descuadres: igual que al empezar |
| `lint` y `build` | ✅ Limpios |

**Sin ver con datos reales**, porque la base de demostración no tiene esos casos: una disputa abierta, una denuncia pendiente, la bienvenida de Google y la página de error. Tampoco se enviaron solicitudes, mensajes ni publicaciones, para no generar avisos ni datos.

---

## 7. Pendiente

1. Revisar a mano las cuatro pantallas anteriores cuando haya datos.
2. Hallazgos menores que siguen abiertos: quitar filtros de uno en uno, enlace para añadir la biografía y zona táctil de los botones de ayuda en línea ([auditoría v3](./UX_UI_AUDIT_v3.md#4-hallazgos-que-estaban-abiertos)).
3. Comprobar a mano las acciones con el bot real de Telegram (del [Hito 7](./HITO7.md#8-pendiente)).

Las capturas de los hitos 4 a 7 muestran el diseño anterior y se conservan como registro de la evolución.
