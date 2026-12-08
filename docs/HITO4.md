# Documentación Técnica — Hito 4: Revisión Móvil Completa

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de trabajo:** `feat/hito4-revision-movil` (integrada en `dev`)  
**Etiqueta de versión:** `v0.4.0-hito4-revision-movil`  
**Estado:** ✅ Completado — bloques 4.1 a 4.6

---

## 1. Resumen Ejecutivo

La mayoría de los estudiantes usan ChronoShare desde el móvil, pero la interfaz se había diseñado y probado en escritorio. En el **Hito 4** se revisa toda la aplicación, incluidas las pantallas con sesión iniciada y la consola de administración, para que **se vea y se use bien en el móvil**. Además, ninguna funcionalidad puede depender del *hover*, que no existe en pantallas táctiles.

El hito no añade funcionalidades de negocio. Mejora la navegación, los formularios, las zonas táctiles y la maquetación, y añade una **comprobación automática** (`npm run check:mobile`) que impide que vuelvan a aparecer los problemas.

| Bloque | Contenido | Estado |
| :--- | :--- | :--- |
| 4.1 | Navegación móvil: menú ☰ con la cuenta, la moderación y el cierre de sesión | ✅ Completado |
| 4.2 | Barra inferior fija con los cinco destinos principales | ✅ Completado |
| 4.3 | Formularios y botones usables con el dedo (teclados, autocompletado, zonas táctiles) | ✅ Completado |
| 4.4 | Revisión página a página a 360 y 390 px, y datos de demostración para el administrador | ✅ Completado |
| 4.5 | Comprobación automática en móvil (`npm run check:mobile`) y ajustes a 320 px | ✅ Completado |
| 4.6 | Limpieza de errores de lint, documentación y validación final en iPhone | ✅ Completado |

**Anchos objetivo:** 320 px (iPhone SE de 1.ª generación), 360 px (Android habitual), 390 px (iPhone actual) y 768 px (tableta vertical). Por debajo de **1024 px** (punto de corte `lg` de Tailwind) se usa la interfaz móvil.

---

## 2. Bloques 4.1 y 4.2 — Navegación Móvil

![Navegación antes y después](./img/hito4/navegacion.png)

**Problema de partida:** la barra superior intentaba mostrar todos los enlaces en cualquier ancho. En el móvil se cortaban los textos («Mis intercambios» en dos líneas), la campana quedaba pegada al borde y el resto de enlaces se salían de la pantalla.

### 2.1. Barra superior (`src/components/Navbar.tsx`)

* Por debajo de `lg`, la barra solo muestra **logo, campana y botón ☰**. En escritorio no cambia nada.
* El **menú ☰** usa la **API nativa `popover`** del navegador (`popoverTarget="mobile-menu"`), así que no necesita estado de React ni JavaScript propio. Se cierra al tocar fuera o con *Escape*, y es accesible por teclado. Contiene:
  * nombre del usuario y saldo (horas disponibles y retenidas);
  * «Mi perfil»;
  * «Moderación» con el contador de tareas pendientes (solo `ADMIN`);
  * «Cerrar sesión».
* Si hay moderación pendiente, el botón ☰ muestra un **punto rojo**, para que el aviso no quede escondido dentro del menú.
* El nombre del usuario solo se muestra a partir de `xl`, porque entre 1024 y 1280 px no cabía.

### 2.2. Barra inferior (`src/components/MobileTabBar.tsx`, nuevo)

* Barra fija con **Inicio**, **Intercambios** (con la insignia de acciones pendientes), **Publicar** (destacado), **Impacto** y **Perfil**. Marca la pestaña activa según la ruta (`usePathname`).
* Respeta la **zona segura del iPhone** (`env(safe-area-inset-bottom)`, con `viewportFit: "cover"` en el *viewport*).
* Se renderiza **fuera del `<header>`**. El `backdrop-blur` de la cabecera crea un bloque contenedor nuevo, y un elemento `fixed` dentro de él dejaría de estar fijado a la pantalla.
* Para que la barra no tape el final de la página, `globals.css` añade margen inferior al `body` solo cuando la barra existe (`body:has(#mobile-tabbar)`) y solo por debajo de `lg`.

![Barra inferior y menú](./img/hito4/menu-movil.png)

### 2.3. Campana de notificaciones

![Campana antes y después](./img/hito4/campana.png)

* En el móvil, el panel ocupa **todo el ancho** (`fixed inset-x-2`) en lugar de colgar del icono y salirse por la izquierda.
* La lista tiene una altura máxima relativa a la pantalla (`100dvh`) con desplazamiento propio (`overscroll-contain`), para que el scroll no arrastre la página de fondo.
* Botón de 44 × 44 px en el móvil.

---

## 3. Bloque 4.3 — Formularios y Uso Táctil

### 3.1. Zonas táctiles

Apple y WCAG 2.5.8 recomiendan **44 px** de alto mínimo para lo que se pulsa con el dedo. Se añaden dos utilidades de Tailwind 4 en `src/app/globals.css`, activas solo por debajo de `lg`:

| Utilidad | Qué hace | Dónde se usa |
| :--- | :--- | :--- |
| `tap` | Altura mínima de 44 px y contenido centrado | Botones y enlaces sueltos (unos 80): acciones, pestañas, «← Volver…», «Ver intercambio →»… |
| `tap-area` | Amplía la zona pulsable con un `::after` invisible, **sin mover nada** | Nombres de autor en tarjetas y reseñas, insignias y enlaces dentro de listas compactas |

### 3.2. Teclados y autocompletado

* **Letra de 16 px en todas las casillas** por debajo de `lg`. Con menos, Safari en iOS **hace zoom** al tocar la casilla y descoloca la página.
* **Inicio de sesión y registro:** `autoComplete` (`email`, `current-password`, `new-password`, `name`) para que el iPhone sugiera las contraseñas guardadas. `autoCapitalize="none"` y `spellCheck={false}` en el correo, y etiquetas asociadas con `id`/`htmlFor`.
* **Buscador del marketplace:** `type="search"` y `enterKeyHint="search"`, para que el teclado muestre «Buscar», más `role="search"`.
* **Horas:** `inputMode="decimal"` para que se abra el teclado numérico con decimales.
* **Fechas** (agenda del intercambio y alta de taller): fecha mínima en el selector nativo para no poder elegir fechas pasadas. Se calcula **solo en el cliente** con `useSyncExternalStore`, porque leer `Date.now()` durante el render rompería la hidratación y la regla de lint `react-hooks/purity`.

### 3.3. Otros ajustes

* `lang="es"`, título y descripción de la página, y `themeColor` en `src/app/layout.tsx`.
* Se elimina el modo oscuro automático incompleto: en móviles con tema oscuro dejaba textos oscuros sobre fondo oscuro. Ahora se declara `color-scheme: light`.
* El fondo del `body` pasa a `slate-50`, el mismo que las páginas, para que no aparezca una franja blanca bajo el contenido en pantallas altas.

---

## 4. Bloque 4.4 — Revisión Página a Página

Se revisaron con capturas a 360 y 390 px **todas las páginas**: públicas, con sesión y de administración.

| Página | Ajuste |
| :--- | :--- |
| Portada | Filtros de categoría y modalidad sin desbordarse; en el móvil, el selector de modalidad muestra «Todas» en lugar del texto largo |
| Alta de servicio | Tercera pestaña «👥 Organizo un taller» en `PublishIntentTabs`, que antes solo era accesible desde escritorio |
| Ficha de intercambio | La fecha de la agenda pone en mayúscula solo la primera letra (`first-letter:uppercase`); el chat no empuja el botón «Enviar» fuera de la pantalla |
| Perfil | Cabecera en columna en el móvil |
| Historial de movimientos | **Corrección de un error:** todos los movimientos se mostraban con «+» en verde. Ahora la retención Escrow y el pago llevan «−» en rojo, con el mismo criterio que el extracto de «Mis intercambios» |
| Administración | Pestañas Disputas / Denuncias / Auditoría en rejilla de tres columnas |
| Edición de servicio | Etiquetas de modalidad sin partir |

### 4.1. Datos de demostración del administrador (`npm run seed:demo-admin`)

Para revisar en el móvil las pantallas con sesión, la cuenta de evaluación necesitaba actividad propia. El script `prisma/seed-demo-admin.ts` le añade:

* un servicio propio («Organización y técnicas de estudio para el primer curso»);
* una solicitud recibida, un intercambio completado con reseña de 5★ y un intercambio aceptado con chat;
* una reserva en el taller «Excel para el TFG»;
* una **disputa abierta** entre dos usuarios de demostración, para poder probar la consola de moderación;
* cuatro notificaciones.

Como los demás scripts de demostración, **solo inserta**: no borra nada y ajusta los saldos de forma relativa con los mismos asientos que la aplicación. Es **idempotente** (no hace nada si ya se ejecutó) y **atómico** (una única transacción). Con `DRY_RUN=1` lo calcula todo y deshace la transacción. Después de ejecutarlo, la auditoría del libro mayor sigue cuadrando: emitidas = en circulación + retenidas + fondo.

### 4.2. Probar `next dev` desde el móvil

Desde Next.js 15, el servidor de desarrollo **bloquea con un 403** el JavaScript que pide un origen distinto de `localhost`. Al abrir la aplicación desde el iPhone por la IP local, la página se veía bien pero **nada interactivo funcionaba** (ni la campana ni los filtros). `next.config.ts` permite ahora las IP de la red local:

```ts
allowedDevOrigins: ["192.168.*.*"],
```

Solo afecta a `next dev`; el build de producción no cambia.

---

## 5. Bloque 4.5 — Comprobación Automática (`npm run check:mobile`)

`scripts/check-mobile.mjs` abre la aplicación en **Chrome headless** mediante el protocolo DevTools, **sin dependencias nuevas**. La recorre a **320, 360, 390 y 768 px**, sin sesión y con la cuenta de evaluación, y en cada página comprueba:

| Tipo | Comprobación |
| :--- | :--- |
| ❌ Error | La página es más ancha que la pantalla (scroll horizontal) |
| ❌ Error | Algún elemento visible se sale por la derecha; se indica cuál |
| ❌ Error | Alguna casilla tiene letra de menos de 16 px (zoom en iOS) |
| ⚠️ Aviso | Botón o enlace de menos de 44 px de alto. Se excluyen los enlaces dentro de un párrafo (excepción «en línea» de WCAG 2.5.8) y se tiene en cuenta la zona ampliada de `tap-area` |

* **Páginas:** 9 públicas y 12 con sesión. Las rutas con identificador (`/services/[id]`, `/exchanges/[id]`, `/workshops/[id]`…) se descubren siguiendo los enlaces, así que funciona con cualquier base de datos.
* **Solo lectura:** navega con GET y solo envía el formulario de inicio de sesión.
* **Código de salida:** 0 si todo está bien, 1 si hay errores y 2 si hay un problema de configuración (por ejemplo, la app no está arrancada). Se puede usar en integración continua.

```bash
npm run check:mobile                                   # contra http://localhost:3000
BASE_URL=http://localhost:3457 npm run check:mobile    # contra otro servidor
WIDTHS=320,390 VERBOSE=1 npm run check:mobile          # otros anchos, mostrando los avisos
```

**Lo que encontró y se corrigió:**

* **A 320 px** la página se salía de la pantalla: las pestañas Ofertas / Busco ayuda / Talleres de la portada desbordaban 30 px y el botón «Entrar / Registrarse» sin sesión, 17 px. Ahora las pestañas forman una rejilla de tres columnas y el botón dice «Entrar» en el móvil.
* **38 zonas táctiles pequeñas** a 390 px: nombres de autor, logo, «📊 Impacto», «Ver perfil completo y reseñas →», «¿Cómo se consiguen las insignias? →», botón de Google, desplegable «¿Hay algún problema?»…

![Portada pública antes y después](./img/hito4/portada-publica.png)

**Resultado final: 84 comprobaciones (21 páginas × 4 anchos) sin errores ni avisos.**

---

## 6. Bloque 4.6 — Cierre

### 6.1. Errores de lint anteriores al hito

`npm run lint` arrastraba tres errores de la regla `react-hooks/set-state-in-effect`: cambios de estado síncronos dentro de un efecto, que provocan renders en cascada.

* **`LoginForm.tsx` y `MarketplaceFilters.tsx`:** los centros RUCT se guardan **junto con la universidad a la que pertenecen**. La lista y el estado «Cargando centros…» se derivan de ese dato durante el render, y el efecto solo cambia estado cuando llega la respuesta. Así tampoco se puede mostrar por error la lista de centros de una universidad anterior si las respuestas llegan desordenadas.
* **`ProfileForm.tsx`:** se elimina el efecto que copiaba las props al estado tras guardar. La página reinicia el formulario con una `key` formada por la universidad y el centro, que es la forma que recomienda React.

### 6.2. Validación técnica

| Comprobación | Resultado |
| :--- | :--- |
| `npm run build` | ✅ Sin errores |
| `npm run lint` | ✅ 0 errores y 0 avisos (antes, 3 errores) |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run check:mobile` (320, 360, 390 y 768 px) | ✅ 84 comprobaciones sin errores ni avisos |
| Auditoría del libro mayor tras `seed:demo-admin` | ✅ Emitidas = en circulación + retenidas + fondo |
| Prueba manual en iPhone (Safari, `next dev` por la red local) | ✅ Navegación, campana, filtros, registro, perfil y formularios |
| Prueba manual en Android | ⏳ **Pendiente:** todavía no se ha probado en un dispositivo Android real |

> **Android:** el ancho típico de Android (360 px) solo se ha comprobado mediante emulación en Chrome headless (`npm run check:mobile`), no en un dispositivo real. Antes de la versión final hay que probar en Android al menos la barra inferior (y su convivencia con la barra de navegación del sistema), el menú ☰ (`popover`), los selectores nativos de fecha y el teclado sobre el chat.
