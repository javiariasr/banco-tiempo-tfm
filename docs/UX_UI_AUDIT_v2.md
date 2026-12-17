# Auditoría UX/UI y de Accesibilidad — ChronoShare (versión 2)

> **Versión 2 (tras el Hito 5).** Repite la auditoría de `docs/UX_UI_AUDIT.md` (versión 1, que no se modifica) con **el mismo método, las mismas vistas y las mismas herramientas**, para medir el efecto de los cambios. Para cada hallazgo de la v1 se indica su estado y cómo se resolvió; al final se añaden los hallazgos nuevos y las mediciones comparadas.

**Fecha:** 9 de diciembre de 2026  
**Versión auditada:** rama `feat/hito5-ux-ui` (bloques 5.0 a 5.8), servida con el **build de producción** (`next start`) en `http://localhost:3457`  
**Alcance:** el mismo de la v1 (marketplace y filtros, ficha y edición, publicación, intercambios, perfil privado y público, y acceso y registro)  
**Referencias:** 10 heurísticas de Nielsen, WCAG 2.2 (nivel AA) y buenas prácticas de diseño de interfaces con Tailwind CSS

---

## 0. Metodología

Idéntica a la de la v1 (apartado 0):

* **Inspección en Chrome sin ventana** a **1440 × 900** y **390 × 844** (emulación táctil), con las mismas **24 vistas por tamaño** (9 sin sesión y 15 con la cuenta de evaluación) y los mismos estados concretos. Lista de vistas en `scripts/audit-ux.ids.json`.
* **Mediciones automáticas** con `npm run audit:ux`: contraste de cada texto frente a su fondo real, controles sin etiqueta, elementos sin nombre accesible, foco, encabezados y regiones, y texto de menos de 12 px. Resultados en `docs/ux-audit/v2/`.
* **Lighthouse** con `npm run lighthouse` (8 páginas, móvil y escritorio, 3 pasadas, mediana): `docs/lighthouse/v2/`.
* **`npm run check:mobile`** a 320, 360, 390 y 768 px.
* **Revisión del código** de cada hallazgo para confirmar su estado.
* **Solo lectura:** solo se envió el formulario de inicio de sesión.

**Única diferencia con la v1:** la inspección de la v1 se hizo sobre `next dev` y esta sobre el build de producción. Las mediciones de `audit:ux` leen el DOM y los estilos calculados, que son los mismos en ambos casos; el botón «N» de `next dev` ya no aparece. Lighthouse se midió en las dos versiones sobre el build de producción.

---

## 1. Resumen Ejecutivo

El Hito 5 resolvió **los tres frentes** señalados en la v1:

1. **Prevención de errores y estado del sistema:** las acciones destructivas piden confirmación en dos pasos y se ven como destructivas sin *hover*; todos los envíos muestran que están en curso; los formularios conservan lo escrito ante un error; y cada intercambio dice cuál es el siguiente paso y de quién.
2. **Lenguaje y modelo mental:** «Escrow» ya no aparece en la interfaz; las horas se escriben de una sola forma («1,5 h»); la portada explica qué es un banco de tiempo a quien llega.
3. **Accesibilidad AA:** contraste AA en todo el texto (187 → 0 fallos en 48 vistas), todos los controles con etiqueta asociada (40 → 0 sin ella), avisos anunciados con el rol ARIA adecuado, foco visible y encabezados correctos. Lighthouse da 100 en accesibilidad en las 16 mediciones.

Quedan abiertos **tres hallazgos parciales y uno pendiente** (apartado 3), todos de severidad media o baja, y aparecen **tres hallazgos nuevos** menores (apartado 4).

### Puntuación global por áreas (v1 → v2)

| Área | v1 | v2 | Motivo del cambio |
| :--- | :---: | :---: | :--- |
| **Usabilidad** | 6 | **8,5** | Confirmaciones, estado de envío, «Próximo paso», formularios sin pérdida de datos y lenguaje llano. Falta el menú de cuenta en escritorio (G-10) y los chips de filtros activos (M-03) |
| **Consistencia visual** | 7 | **9** | Un solo formato de horas, un solo formulario por tipo de anuncio, tres anchos de página, iconos SVG y componentes compartidos |
| **Accesibilidad** | 5,5 | **9** | Contraste AA, etiquetas asociadas, avisos anunciados, foco visible, encabezados correctos y Lighthouse 100 en accesibilidad. Sin probar todavía con lector de pantalla real |
| **Responsive** | 8 | **9,5** | Filtros en hoja inferior, barra «Solicitar», paginación, combobox en lugar de un `select` de 100 opciones y saldo compacto |
| **Global** | 6,6 | **9** | Media de las cuatro áreas |

### Estado de los 44 hallazgos

| Pantalla / componente | Hallazgos | ✅ Resuelto | 🟨 Parcial | ⬜ Pendiente |
| :--- | :---: | :---: | :---: | :---: |
| Global (navegación, componentes y tokens) | 14 | 13 | — | 1 |
| Marketplace `/` y filtros | 8 | 7 | 1 | — |
| Ficha `/services/[id]` y edición | 7 | 7 | — | — |
| Publicación `/services/new` | 2 | 2 | — | — |
| Intercambios `/exchanges` y `/exchanges/[id]` | 6 | 6 | — | — |
| Perfil `/profile` y `/users/[id]` | 4 | 3 | 1 | — |
| Acceso y registro `/login` | 3 | 2 | 1 | — |
| **Total** | **44** | **40** | **3** | **1** |

*(41 hallazgos de la inspección inicial más los 3 que añadió Lighthouse en el Anexo A de la v1: M-07, S-07 y M-08.)*

Por severidad: el único 🔴 (G-01) y los 12 🟠 (los 11 de la v1 más M-07) están **resueltos**; lo que queda abierto es 🟡 o 🟢.

---

## 2. Estado de cada hallazgo de la v1

### 2.1. Global

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| G-01 🔴 | Acciones destructivas sin confirmación | ✅ | `ConfirmButton` en dos pasos con el efecto sobre las horas y foco en «No»; estilo rojo siempre visible; cancelar un aceptado pasa a «¿Hay algún problema?» | 5.2, 5.4 |
| G-02 🟠 | Envíos sin estado | ✅ | `SubmitButton` (`useFormStatus`) en 21 botones; `pending` de `useActionState` en los formularios de publicación | 5.2, 5.7 |
| G-03 🟠 | Jerga «Escrow» | ✅ | 0 textos visibles; vocabulario «horas reservadas»; traducción al mostrar los movimientos antiguos; `HoursExplainer` en `popover` | 5.3 |
| G-04 🟠 | Contraste insuficiente | ✅ | Norma de color aplicada en toda la app; `text-slate-400` queda solo en casillas desactivadas (exentas, WCAG 1.4.3) | 5.1 |
| G-05 🟠 | Etiquetas no asociadas | ✅ | `htmlFor`/`id` en todos los controles, `fieldset` en la modalidad, etiqueta oculta en el chat y combobox con etiqueta | 5.1, 5.6 |
| G-06 🟠 | 404 y 500 en inglés | ✅ | `not-found.tsx` y `error.tsx` en castellano, con barra, pie y salidas | 5.1 |
| G-07 🟠 | Avisos sin anunciar | ✅ | `Alert` con `role="alert"`/`role="status"`; chat con `role="log"` y `aria-live`; errores de formulario con `aria-describedby` | 5.1, 5.2 |
| G-08 🟡 | Formato de horas incoherente | ✅ | `formatHours` único («1,5 h»); de 44 `toFixed()` quedan 2, ambos internos (no se muestran) | 5.1 |
| G-09 🟡 | Foco débil | ✅ | `:focus-visible` común y enlace «Saltar al contenido» | 5.1 |
| G-10 🟡 | Barra de escritorio saturada | ⬜ | Sin cambios de estructura. Sí mejoró el contenido: saldo sin abreviaturas («3 h disponibles · 2 h reservadas») e iconos SVG | — |
| G-11 🟡 | Texto de menos de 12 px | ✅ | Todo el texto informativo a 12 px o más; solo las insignias numéricas usan 11 px en negrita, como proponía la v1 | 5.1 |
| G-12 🟢 | Anchos dispares | ✅ | `PageShell` con tres anchos con nombre en las 18 páginas; perfil en dos columnas | 5.8 |
| G-13 🟢 | Emojis como iconos | ✅ | `lucide-react` en barras, campana, pestañas, modalidades y estados; los emojis quedan en textos de tono cercano | 5.8 |
| G-14 🟢 | Sin pie de página | ✅ | `Footer` en todas las páginas, por encima de la barra inferior en el móvil | 5.8 |

### 2.2. Marketplace y filtros

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| M-01 🟠 | La portada no explica el producto | ✅ | Portada estática para visitantes con propuesta de valor, tres pasos, confianza y cifras en vivo; LCP 0,9 s | 5.5 |
| M-02 🟠 | Filtros en la primera pantalla del móvil | ✅ | Buscador y «Filtros (n)» con hoja inferior `<dialog>` | 5.6 |
| M-03 🟡 | Estado vacío sin orientación | 🟨 | El botón «Filtros (n)» dice cuántos filtros hay activos y «Limpiar filtros» los quita. **Faltan** los chips para quitar los filtros de uno en uno y la salida «Pídelo en Busco ayuda» | 5.6 |
| M-04 🟡 | Atajos sin estado | ✅ | Conmutadores con `aria-pressed` y «✓» cuando están activos | 5.6 |
| M-05 🟡 | Sin paginación | ✅ | 12 por página, «Ver más» que conserva filtros y posición, «Mostrando 12 de 30» | 5.6 |
| M-06 🟢 | Tarjeta con área pulsable pequeña | ✅ | Tarjeta entera pulsable, precio como insignia, metadatos en una línea | 5.8 |
| M-07 🟠 | Zonas táctiles solapadas | ✅ | Nombre e insignias en la misma fila; `check:mobile` vigila los solapes | 5.1 |
| M-08 🟢 | Enlaces «Ver» con el mismo nombre | ✅ | El enlace de cada tarjeta es ahora su título | 5.1, 5.8 |

### 2.3. Ficha de servicio y edición

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| S-01 🟠 | Acción principal muy abajo en el móvil | ✅ | Barra fija «Solicitar» encima de la barra inferior | 5.6 |
| S-02 🟡 | No se explica qué pasa con las horas | ✅ | Microtexto bajo el botón y «¿Cómo funciona?» | 5.3 |
| S-03 🟡 | Encabezados rotos | ✅ | `H2` con un único estilo | 5.1 |
| S-04 🟡 | Se pierde lo escrito | ✅ | `useActionState` con errores por campo, sin restablecer el formulario | 5.2, 5.7 |
| S-05 🟡 | Alta y edición distintas | ✅ | Un único `ServiceForm` | 5.2 |
| S-06 🟢 | Resumen de IA con una reseña | ✅ | Desde 3 valoraciones (también en el servidor) y «Resumen de opiniones (generado con IA)» | 5.8 |
| S-07 🟡 | Orden de encabezados (Lighthouse) | ✅ | `heading-order` ya no falla | 5.1 |

### 2.4. Publicación

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| N-01 🟡 | Asistente de IA que compite con el formulario | ✅ | Asistente plegado («¿Te ayudo a redactarlo?») y contador de caracteres | 5.8 |
| N-02 🟢 | Sin vista previa ni ayuda para el precio | ✅ | Vista previa en vivo con la misma cabecera del catálogo y «La mayoría de servicios cuestan entre 1 y 2 h» (comprobado: 29 de 31) | 5.8 |

### 2.5. Intercambios

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| X-01 🟠 | Sin siguiente paso | ✅ | `ExchangeTimeline` y «Próximo paso» por rol y estado | 5.4 |
| X-02 🟡 | Tarjetas sin jerarquía | ✅ | Grupos «Requieren tu acción / En curso / Historial», tarjeta pulsable con el próximo paso y acciones rápidas; cancelar, solo en la sala. *No se añadió el contador de mensajes nuevos* | 5.4 |
| X-03 🟡 | Extracto difícil de seguir | ✅ | Vocabulario llano, signo «−» explícito y cada movimiento enlazado a su intercambio. *El extracto no se pliega en el móvil; con el saldo compacto y el historial plegado ya no ocupa la primera pantalla* | 5.3 |
| X-04 🟡 | Chat poco accesible | ✅ | Etiqueta, `aria-live`, estado vacío legible que sugiere el primer mensaje y remitentes a 12 px | 5.1 |
| X-05 🟢 | Explicación del Fondo repetida | ✅ | Resumen de una línea y detalle plegado | 5.4 |
| X-06 🟢 | «Desplegar» | ✅ | Chevron SVG que gira al abrir | 5.4 |

### 2.6. Perfil

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| P-01 🟡 | Universidad con dos controles | ✅ | `UniversityCombobox` en registro, perfil y filtros | 5.6 |
| P-02 🟡 | Tarjetas de saldo apiladas | ✅ | `BalanceSummary` compacto y compartido | 5.8 |
| P-03 🟢 | Correo desactivado sin explicación | ✅ | `readOnly` y ayuda asociada | 5.8 |
| P-04 🟢 | Estados vacíos del perfil público | 🟨 | El contraste ya cumple (`slate-500`, 4,8:1). **Falta** el enlace «Añade una biografía → Editar perfil» cuando es el perfil propio | 5.1 |

### 2.7. Acceso y registro

| ID | Hallazgo | Estado | Cómo se resolvió | Bloque |
| :--- | :--- | :---: | :--- | :---: |
| L-01 🟠 | Acceso sin contexto | ✅ | `main` y `h1`, dos columnas con la propuesta de valor, enlace de vuelta y pie | 5.1, 5.5 |
| L-02 🟡 | Registro largo | ✅ | Afiliación opcional plegada, «Mostrar» contraseña y requisito asociado con `aria-describedby` | 5.5 |
| L-03 🟡 | Error de acceso | 🟨 | El error se anuncia (`Alert`, `role="alert"`). **Aplazado por decisión del proyecto:** «¿Has olvidado tu contraseña?» con el flujo de recuperación de Supabase, que se estudiará con la gestión de cuentas | 5.1 |

---

## 3. Lo que queda abierto

| ID | Qué falta | Severidad | Propuesta |
| :--- | :--- | :---: | :--- |
| G-10 | Menú de cuenta en escritorio para descargar la barra superior | 🟡 | Botón con iniciales y saldo que agrupe perfil, moderación y cerrar sesión (reutilizando el menú del móvil) |
| M-03 | Chips de filtros activos y salida a «Busco ayuda» en el estado vacío | 🟡 | Fila de chips con ✕ encima de los resultados y «¿No lo encuentras? Pídelo en Busco ayuda» |
| P-04 | Enlace a editar el perfil desde el propio perfil público vacío | 🟢 | «Añade una biografía → Editar perfil» solo cuando el perfil es el del usuario |
| L-03 | Recuperación de contraseña | 🟡 | Flujo `resetPasswordForEmail` de Supabase (pendiente de estudio) |

---

## 4. Hallazgos nuevos de la v2

| ID | Hallazgo | Severidad | Detalle |
| :--- | :--- | :---: | :--- |
| V2-01 | Botones de ayuda dentro de una frase de 16 px de alto («¿Qué son?», «¿Cómo funcionan las horas?») | 🟢 | Los marca `check:mobile` como zona táctil pequeña. Van en línea con el texto, que es la excepción «en línea» de WCAG 2.5.8, pero en el móvil convendría ampliar su zona táctil con `tap-area` |
| V2-02 | En el tablón, la tarjeta de una petición **propia** muestra «Ofrecerme →» | 🟢 | La tarjeta lleva igualmente a la ficha, donde se gestionan las ofertas; el texto debería ser «Ver ofertas» cuando el autor es el usuario |
| V2-03 | «Cómo funciona», en el pie, lleva a la portada de visitantes | 🟢 | Con sesión iniciada se ve también su llamada «Crear cuenta». Una página propia de «Cómo funciona» lo resolvería |

Durante el hito aparecieron además tres problemas que se corrigieron en el momento y no llegan a la v2: el restablecimiento de los formularios de React 19 (los `radio` y `select` volvían a su valor inicial tras un error), un error de hidratación del explicador de horas (`div` dentro de `p`) y el LCP de 3,1 s de la portada.

---

## 5. Mediciones comparadas

Las mediciones se repitieron con los mismos scripts y en las mismas condiciones que la línea base (build de producción en local y la cuenta de evaluación). Resultados completos en `docs/lighthouse/v2/RESUMEN.md` y JSON por vista en `docs/ux-audit/v2/`.

**Auditoría automática (`npm run audit:ux`, 24 rutas × 2 anchos = 48 vistas):**

| Comprobación | v1 | v2 |
| :--- | ---: | ---: |
| Textos por debajo del contraste AA | 187 | **0** |
| Controles de formulario sin etiqueta asociada | 40 | **0** |
| Textos de menos de 12 px | 197 | **15** ¹ |
| Vistas sin una única `H1` | 6 | **0** |
| Vistas sin `main` | 6 | **0** |
| Controles sin nombre accesible / sin foco visible | 0 / 0 | 0 / 0 |

¹ Los 15 casos son siempre la cifra de la insignia de pendientes (11 px en negrita), que es la excepción prevista en G-11.

**Lighthouse (mediana de 3 pasadas por página y formato):**

| Página | Rend. móvil | Rend. escritorio | Accesibilidad (móvil / escritorio) | TBT móvil | LCP móvil |
| :--- | :---: | :---: | :---: | ---: | ---: |
| Portada | 94 → 93 | 100 → 100 | 92 → **100** / 92 → **100** | 286 → 332 ms | 0,9 → 0,9 s |
| Acceso | 95 → 93 | 100 → 100 | 94 → **100** / 94 → **100** | 264 → 327 ms | 0,8 → 0,9 s |
| Ficha de servicio | 90 → 83 | 100 → 100 | 93 → **100** / 93 → **100** | 280 → 421 ms | 2,8 → 3,2 s |
| Perfil público | 77 → **84** | 100 → 100 | 95 → **100** / 95 → **100** | 600 → 383 ms | 3,4 → 3,2 s |
| Inicio con sesión | 88 → 81 | 100 → 100 | 92 → **100** / 92 → **100** | 487 → 416 ms | 0,9 → 3,4 s |
| Mis intercambios | 81 → 81 | 100 → 100 | 96 → **100** / 95 → **100** | 551 → 405 ms | 2,9 → 3,5 s |
| Intercambio | 77 → **80** | 100 → 100 | 96 → **100** / 96 → **100** | 595 → 403 ms | 3,3 → 3,6 s |
| Mi perfil | 89 → 82 | 100 → 100 | 85 → **100** / 85 → **100** | 444 → 400 ms | 0,9 → 3,4 s |

Buenas prácticas: 100 en todas las páginas, igual que en la v1. CLS: 0,02 como máximo.

**Por qué baja el rendimiento móvil en «Inicio con sesión» y «Mi perfil».** El contenido no llega más tarde: cambia **qué elemento mide Lighthouse** como LCP (el elemento más grande de la primera pantalla).

* En la v1, ese elemento era el subtítulo fijo de la cabecera (en el inicio) y el subtítulo de la página (en el perfil). Los dos llegan con el primer HTML, y por eso marcaban 0,9 s. El contenido real llegaba después, en streaming, pero quedaba por debajo de la primera pantalla.
* En la v2, gracias a los arreglos M-02 (filtros en hoja) y P-02 (saldo compacto), lo primero que se ve es ese contenido real: la primera tarjeta del catálogo y el formulario del perfil. Lighthouse lo mide ahora, y llega a ~3,4 s, igual que antes.

Es un compromiso consciente: se gana una primera pantalla útil y se pierde una cifra que antes medía un subtítulo. En la ficha de servicio, el elemento LCP es el mismo en las dos versiones, y la diferencia (2,8 → 3,2 s) está dentro de la variación entre pasadas (80–85 en la v2).

Durante el hito se detectó y corrigió una regresión real. Al añadir el pie común (5.8), este quedaba dentro de la primera pantalla bajo el esqueleto y saltaba al llegar el contenido: CLS de **0,665** en el inicio y 0,297 en el perfil. Se resolvió reservando la altura de la pantalla en `main` (`min-h-[calc(100svh-4rem)]`) y con `scrollbar-gutter: stable`, y el CLS volvió a 0.

---

## 6. Lo que sigue funcionando bien

Todo lo del apartado 4 de la v1 se ha mantenido: sin desbordamientos de 320 a 1440 px, zonas táctiles de 44 px, casillas de 16 px, navegación móvil con barra inferior, nombres accesibles en todos los controles y una sola `H1` por página (ahora también en `/login`).

**Fuera de alcance, como en la v1:** la prueba con lector de pantalla real (VoiceOver y TalkBack) y en un Android real, que quedan como validación manual pendiente.
