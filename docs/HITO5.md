# Documentación Técnica — Hito 5: Evaluación Heurística y Refinamiento de la Interfaz

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de trabajo:** `feat/hito5-ux-ui`  
**Etiqueta de versión:** `v0.5.0-hito5-ux-ui` (al integrar en `dev`)  
**Estado:** ✅ Completado — bloques 5.0 a 5.9

---

## 1. Resumen Ejecutivo

Tras el Hito 4, ChronoShare funcionaba bien en el móvil, pero nadie había evaluado **si la interfaz se entiende, si protege al usuario de sus propios errores y si es accesible**. El **Hito 5** aplica un ciclo completo de **evaluación heurística y refinamiento iterativo**:

1. **Medir:** auditoría experta con las 10 heurísticas de Nielsen y WCAG 2.2 AA (`docs/UX_UI_AUDIT.md`, versión 1, congelada) más una línea base de Lighthouse reproducible.
2. **Priorizar:** 44 hallazgos clasificados por severidad y agrupados en una hoja de ruta de tres fases.
3. **Corregir:** ocho bloques de trabajo, cada uno con su commit, sus pruebas y su revisión en el móvil.
4. **Volver a medir** con el mismo método y las mismas herramientas (`docs/UX_UI_AUDIT_v2.md` y Lighthouse v2).

El hito no añade funcionalidades de negocio: cambia **cómo** se usan las que ya existían.

| Bloque | Contenido | Estado |
| :--- | :--- | :--- |
| 5.0 | Auditoría v1, línea base de Lighthouse y scripts de medición (`npm run lighthouse`, `npm run audit:ux`) | ✅ Completado |
| 5.1 | Arreglos rápidos de accesibilidad: contraste, etiquetas, avisos, foco, 404/500 en castellano | ✅ Completado |
| 5.2 | Acciones seguras: confirmación en dos pasos, botones que muestran el envío, formularios que no pierden datos | ✅ Completado |
| 5.3 | Lenguaje llano para las horas, sin «Escrow», y explicación en contexto | ✅ Completado |
| 5.4 | Intercambio guiado: línea de pasos y recuadro «Próximo paso» según el rol | ✅ Completado |
| 5.5 | Portada para visitantes y acceso en dos columnas | ✅ Completado |
| 5.6 | Móvil sin fricción: filtros en hoja inferior, «Ver más», barra «Solicitar» y buscador de universidad | ✅ Completado |
| 5.7 | Formularios de publicación unificados que no pierden datos | ✅ Completado |
| 5.8 | Pulido visual: anchos comunes, pie, tarjetas pulsables, vista previa, esqueletos e iconos SVG | ✅ Completado |
| 5.9 | Auditoría v2, Lighthouse v2, esta memoria y README | ✅ Completado |

**Resultado en cifras (v1 → v2):** 

* **Accesibilidad (Lighthouse):** de 85–96 a **100 en las 16 mediciones** (8 páginas × móvil y escritorio).
* **Auditoría automática de 48 vistas** (24 rutas × 390 y 1440 px): fallos de contraste **187 → 0**, controles sin etiqueta **40 → 0**, texto de menos de 12 px **197 → 15** (todos son la insignia numérica de 11 px) y vistas sin una única `H1` o sin `main` **6 → 0**.
* **Hallazgos:** de los 44, **40 resueltos**, 3 parciales y 1 pendiente.
* **Puntuación heurística global:** **6,6 → 9 sobre 10**.
* **Rendimiento:** escritorio se mantiene en **100** en todas las páginas y el TBT móvil baja en cinco de las ocho páginas medidas. En dos páginas móviles con sesión, la nota baja (88 → 81 y 89 → 82) porque el contenido real pasa a la primera pantalla y Lighthouse empieza a medirlo (apartado 4.4).

---

## 2. Metodología

### 2.1. Herramientas de medición (bloque 5.0)

Las tres herramientas son scripts del propio proyecto, sin dependencias, que controlan Chrome sin ventana con el protocolo DevTools. Así la medición se puede repetir exactamente igual antes y después.

| Comando | Qué mide | Salida |
| :--- | :--- | :--- |
| `npm run audit:ux` (`scripts/audit-ux.mjs`) | En cada una de las **24 vistas** (9 públicas y 15 con sesión, incluidos estados concretos como un intercambio aceptado o un filtro sin resultados): contraste real de cada texto (convirtiendo `oklch()`), controles sin etiqueta, elementos sin nombre accesible, foco visible, texto de menos de 12 px, encabezados y regiones | `docs/ux-audit/<versión>/{movil,escritorio}/*.json` |
| `npm run lighthouse` (`scripts/lighthouse.mjs`) | Lighthouse 13 en **8 páginas**, móvil (Moto G Power, 4G lenta, CPU ×4) y escritorio, **3 pasadas** por combinación y mediana. Inicia sesión por CDP para medir las páginas privadas | `docs/lighthouse/<versión>/` con `RESUMEN.md` |
| `npm run check:mobile` (`scripts/check-mobile.mjs`, Hito 4, ampliado) | Desbordamientos, casillas que provocan zoom en iOS, zonas táctiles de menos de 44 px y, desde este hito, **zonas táctiles que se solapan** (WCAG 2.5.8) | Consola; termina con error si hay fallos de maquetación |

Todas son **de solo lectura**: no pulsan botones que cambien datos y el único formulario que envían es el de inicio de sesión.

### 2.2. Condiciones de medición

* Siempre sobre el **build de producción** (`npm run build && npx next start -p 3457`): `next dev` sirve el código sin minificar y falsea el rendimiento (la primera medición, sobre `next dev`, daba 79 en la portada).
* Con la máquina sin otra carga: el TBT de Lighthouse depende de la CPU libre (`benchmarkIndex`), así que la v1 y la v2 se midieron con el servidor de desarrollo parado.
* Mismos anchos (390 × 844 y 1440 × 900), mismas vistas y misma cuenta de evaluación.

---

## 3. Bloques de trabajo

### 3.1. Bloque 5.1 — Arreglos rápidos de accesibilidad

* **Contraste (G-04):** norma «el texto nunca más claro que `slate-500` sobre blanco, ni que `slate-600` si mide 12 px o sobre fondos tintados». `amber-600` → `amber-700`, `emerald-600` → `emerald-700`; insignias numéricas `bg-amber-400 text-amber-950` y `bg-rose-600`.
* **Etiquetas (G-05):** `htmlFor`/`id` en todos los controles; la modalidad pasa a `fieldset` con `legend`; el chat tiene etiqueta oculta.
* **Avisos (G-07):** componente `Alert` (`error` → `role="alert"`, `success` → `role="status"`); chat con `role="log"` y `aria-live`.
* **Foco (G-09):** un `:focus-visible` común en `globals.css` y enlace «Saltar al contenido» con `<main id="main">`.
* **Errores (G-06):** `src/app/not-found.tsx` y `src/app/error.tsx` en castellano, con la barra y salidas.
* **Estructura (S-03, S-07, L-01):** `H2` en lugar de `H3` en la ficha; `/login` con `main` y `h1`.
* **Zonas táctiles (M-07, M-08):** nombre e insignias del autor en la misma fila para que sus zonas ampliadas no se pisen; nombre accesible único en los enlaces «Ver».
* **Formato (G-08, G-11):** `src/lib/format.ts` (`formatHours`, `formatHoursLong`, `formatRating`, `formatNumber`) con coma decimal española; ningún texto informativo por debajo de 12 px.

### 3.2. Bloque 5.2 — Acciones seguras

* **`ConfirmButton` (G-01):** cancelar o rechazar pide confirmación en dos pasos, en línea y sin modales; el texto dice qué pasará con las horas y a quién afecta, y el foco va a «No». El estilo destructivo se ve siempre, sin depender del *hover*.
* **`SubmitButton` (G-02):** con `useFormStatus`, desactiva el botón, cambia el texto («Enviando…») y muestra un indicador mientras la acción del servidor está en curso. 21 formularios lo usan.
* **`ServiceForm` (S-04, S-05):** un único formulario de servicio para alta y edición con `useActionState`: si el servidor rechaza algo, **no se pierde lo escrito** y cada campo muestra su error (`aria-invalid`, `aria-describedby`, foco al primero). Validación pura en `src/lib/service-form.ts`.

### 3.3. Bloque 5.3 — Lenguaje llano para las horas

* «Escrow» desaparece de la interfaz (18 textos): «horas reservadas», «Reserva de horas», «Pago», «Cobro», «Devolución». El término se mantiene solo en el código y la documentación técnica.
* Los movimientos antiguos guardados con «Escrow» en la base de datos **no se modifican** (regla de no tocar datos): se traducen al mostrarlos (`displayTransactionDescription` en `src/lib/hours-vocabulary.ts`).
* `HoursExplainer`: botón «¿Cómo funcionan las horas?» con un `popover` nativo (funciona con el dedo), junto al saldo y justo antes de solicitar (S-02).
* Extracto con signo explícito «−» (U+2212) y cada movimiento enlazado a su intercambio (X-03).

### 3.4. Bloque 5.4 — Intercambio guiado

* `src/lib/exchange-steps.ts` calcula, para cada intercambio y rol, la **línea de pasos** (Solicitado → Aceptado → Sesión acordada → Completado, con `aria-current="step"`) y el **«Próximo paso»** («Después de la sesión, pulsa Confirmar para pagar 1 h a Álvaro»).
* Horas según el estado: «reservadas», «pagadas» o «devueltas» (X-01).
* `/exchanges` agrupado en «Requieren tu acción», «En curso» e «Historial» (plegado), con tarjetas enteras pulsables y acciones rápidas (X-02). Cancelar un intercambio aceptado pasa a «¿Hay algún problema?».
* La explicación del Fondo Comunitario se pliega en un `<details>` (X-05) y «Desplegar» se sustituye por un chevron (X-06).

### 3.5. Bloque 5.5 — Portada para visitantes

* `src/proxy.ts` (el antiguo *middleware* en Next 16) reescribe `/` a `/inicio-visitante` cuando no hay sesión. Así la portada de visitantes es **estática** y la del catálogo sigue siendo dinámica.
* `VisitorLanding`: propuesta de valor, «Cómo funciona» en tres pasos, confianza (todas las afirmaciones se comprobaron en el código) y cifras en vivo de `/impact` (M-01).
* `/login` en dos columnas con la propuesta de valor, contraseña con «Mostrar» (`PasswordInput`) y la afiliación opcional plegada (L-01, L-02).
* **Rendimiento:** el LCP de la portada bajó de 3,1 s a 0,9 s al sacar el titular del `Suspense` que esperaba a las cookies.

### 3.6. Bloque 5.6 — Móvil sin fricción

* **Filtros en hoja inferior (M-02):** en el móvil quedan el buscador y «Filtros (n)», que abre un `<dialog>` con `showModal()`; en escritorio siguen a la vista.
* **`UniversityCombobox` (P-01):** un único combobox ARIA 1.2 para 100 universidades (busca por siglas o nombre, sin tildes, con teclado) en el catálogo, el registro y el perfil, en lugar de un filtro más un `select`.
* **Paginación acumulativa (M-05):** 12 por página con «Ver más» que conserva los filtros y la posición; contador «Mostrando 12 de 30».
* **Barra fija «Solicitar» (S-01):** en la ficha, en el móvil, siempre a mano encima de la barra inferior; lleva a la tarjeta que explica la reserva de horas.

### 3.7. Bloque 5.7 — Formularios de publicación

* Petición de ayuda y taller con el mismo patrón que servicios: validación pura (`help-request-form.ts`, `workshop-form.ts`) y `useActionState`.
* Piezas comunes en `src/components/FormField.tsx`: `fieldClass`, `FieldError`, `describedBy`, `useFocusFirstError`, `ModalityField` y `CharCount`.
* **Error encontrado y corregido:** con `<form action={…}>`, React 19 restablece el formulario al terminar la acción. Los textos se vuelven a pintar desde el estado, pero **los `radio` y los `select` volvían a su valor inicial**. Se envía con `onSubmit` + `startTransition` (`submitWithoutReset`) y el botón recibe `pending` de `useActionState`.

### 3.8. Bloque 5.8 — Pulido visual

| Cambio | Hallazgo |
| :--- | :--- |
| `PageShell` y tres anchos con nombre (`container-form` 42rem, `container-detail` 56rem, `container-list` 72rem) en las 18 páginas; perfil en dos columnas | G-12 |
| Iconos SVG (`lucide-react`, `currentColor`, `aria-hidden`) en barras, campana, pestañas, modalidades y estados (`StatusBadge`) | G-13 |
| `Footer` con Cómo funciona, Impacto, Insignias, Fondo Comunitario y autoría | G-14 |
| Tarjetas enteras pulsables (enlace «estirado»), precio como insignia y metadatos en una línea (`CardHeader`) | M-06 |
| `BalanceSummary` compacto y compartido por el perfil y `/exchanges` | P-02 |
| Asistente de IA plegado, contador de caracteres y vista previa en vivo de la tarjeta | N-01, N-02 |
| Resumen de opiniones con IA solo desde 3 valoraciones | S-06 |
| Esqueletos de carga en lugar de «Cargando…» | — |
| Correo del perfil de solo lectura y con explicación | P-03 |

---

## 4. Evaluación Heurística y Refinamiento Iterativo de la Interfaz

*Apartado preparado para la defensa del TFM.*

### 4.1. El ciclo seguido

```text
 Auditoría v1          Hoja de ruta            8 bloques                Auditoría v2
 (Nielsen + WCAG  ──▶  priorizada por    ──▶   (commit, pruebas,  ──▶   (mismo método y
  + Lighthouse)        severidad               revisión móvil)          mismas herramientas)
        ▲                                                                     │
        └─────────────── hallazgos nuevos y pendientes ◀─────────────────────┘
```

La evaluación **no fue un paso único**: Lighthouse encontró tres problemas que la inspección manual no había visto (M-07, S-07, M-08), y durante los bloques aparecieron otros que se corrigieron sobre la marcha (el restablecimiento de formularios de React 19, el error de hidratación del explicador de horas o el LCP de la portada). El comprobador automático se fue ampliando para que cada problema encontrado no pudiera volver.

### 4.2. Hallazgos principales: problema, justificación, solución y resultado

| ID | Problema detectado (v1) | Justificación teórica | Solución implementada | Antes → después |
| :--- | :--- | :--- | :--- | :--- |
| G-01 🔴 | Cancelar o rechazar un intercambio se ejecutaba con **un solo toque**, sin confirmación, y en el móvil no parecía destructivo (rojo solo con *hover*) | Nielsen 5 (*Prevención de errores*) y 3 (*Control y libertad*): sin deshacer, y afecta a otra persona | `ConfirmButton` en dos pasos y en línea, con el efecto sobre las horas y el foco en «No»; estilo rojo siempre visible | 1 toque → 2 toques con explicación; 14 acciones protegidas |
| G-02 🟠 | Los botones no cambiaban al enviar; con red lenta se repetía el toque | Nielsen 1 (*Visibilidad del estado*); WCAG 4.1.3 | `SubmitButton` con `useFormStatus`: desactivado, «Enviando…» e indicador | 0 → 21 botones de envío con estado |
| G-03 🟠 | La garantía de las horas se explicaba con la palabra técnica **«Escrow»** | Nielsen 2 (*Relación con el mundo real*) y 10 (*Ayuda*) | Vocabulario único («horas reservadas»), traducción al mostrar sin tocar los datos y explicación en un `popover` | 18 textos con «Escrow» → 0 |
| G-04 🟠 | Texto secundario por debajo del contraste mínimo (2,6:1) | WCAG 1.4.3 (AA, 4,5:1) | Norma de color: `slate-500`/`slate-600`, `amber-700`, `emerald-700` | 187 → 0 fallos de contraste en 48 vistas; `text-slate-400` 36 → 3 usos (solo casillas desactivadas) |
| G-05 🟠 | 17 controles con etiqueta visible pero no asociada | WCAG 1.3.1, 4.1.2 y 3.3.2 | `htmlFor`/`id`, `fieldset`/`legend` y etiqueta oculta en el chat | 40 → 0 controles sin etiqueta en 48 vistas; Lighthouse ya no marca `label` ni `select-name` |
| M-01 🟠 | La portada no explicaba qué es un banco de tiempo a quien llegaba por primera vez | Nielsen 2 y 10; primera impresión | Portada estática para visitantes (propuesta de valor, 3 pasos, confianza, cifras en vivo) servida por `proxy.ts` | LCP de la portada 3,1 s → 0,9 s |
| M-02 🟠 | En el móvil, los filtros ocupaban la primera pantalla: el primer servicio empezaba a ~600 px | Nielsen 8 (*Minimalismo*) y 7 (*Eficiencia*) | Buscador + «Filtros (n)» que abre una hoja inferior `<dialog>` | Primer servicio visible en la primera pantalla |
| X-01 🟠 | Nadie decía cuál era el **siguiente paso** de un intercambio | Nielsen 1 y 6 (*Reconocer antes que recordar*) | Línea de pasos y recuadro «Próximo paso» por rol y estado; horas «reservadas/pagadas/devueltas» | Cada estado y rol tiene una instrucción explícita |
| S-01 🟠 | En el móvil, «Solicitar» quedaba a ~1.050 px de una página de 1.518 px | Nielsen 7; Ley de Fitts | Barra fija «Solicitar» encima de la barra inferior | Acción visible en todo momento |
| S-04 🟡 | Si el servidor rechazaba un formulario, **se perdía lo escrito** | Nielsen 9 (*Recuperarse de errores*); WCAG 3.3.1 y 3.3.3 | `useActionState` con errores por campo en los tres formularios de publicación | 0 datos perdidos; error junto al campo y foco en él |
| P-01 🟡 | Elegir universidad exigía dos controles (filtro + `select` de 100 opciones) | Nielsen 8 y 7 | `UniversityCombobox` ARIA 1.2 compartido | 2 controles → 1 |
| M-06 🟢 | Solo el botón «2h · Ver» era pulsable en una tarjeta grande | Ley de Fitts; Nielsen 8 | Tarjeta entera pulsable y precio como insignia | Zona pulsable: botón → tarjeta completa |
| G-13 🟢 | Emojis como iconos: distintos en cada sistema y leídos por el lector de pantalla | Nielsen 4; WCAG 1.1.1 | Iconos SVG con `currentColor` y `aria-hidden` | Navegación y estados con iconos coherentes |

### 4.3. Antes y después

Capturas a tamaño real de pantalla (390 × 844 en el móvil y 1440 × 900 en el escritorio), hechas con el build de producción y la cuenta de evaluación. Las de la v1 están en `docs/img/ux-audit/`, y las de este hito en `docs/img/hito5/`.

| Antes (v1) | Después (v2) |
| :---: | :---: |
| ![Primera pantalla en el móvil, v1](./img/ux-audit/movil-primera-pantalla.png) | ![Catálogo en el móvil, v2](./img/hito5/movil-catalogo.png) |
| Los filtros ocupan la primera pantalla; el primer servicio empieza a ~600 px (M-02) | Buscador y botón «Filtros»; las tarjetas pulsables se ven desde el principio |
| ![Intercambio aceptado, v1](./img/ux-audit/intercambio-aceptado.png) | ![Intercambio con próximo paso, v2](./img/hito5/movil-intercambio-proximo-paso.png) |
| Estado «Aceptado» sin indicar qué hacer ahora ni quién debe hacerlo (X-01) | Línea de pasos y recuadro «Próximo paso» con la fecha y el efecto sobre las horas |

**Otras pantallas del después:**

| | |
| :---: | :---: |
| ![Hoja de filtros](./img/hito5/movil-hoja-filtros.png) | ![Barra Solicitar](./img/hito5/movil-ficha-barra-solicitar.png) |
| Filtros en hoja inferior (M-02) | Barra fija «Solicitar» en la ficha (S-01) |
| ![¿Hay algún problema?](./img/hito5/movil-hay-algun-problema.png) | ![Perfil](./img/hito5/movil-perfil.png) |
| Acciones de riesgo agrupadas, con confirmación en dos pasos (G-01) | Saldo compacto y formulario de perfil |
| ![Portada de visitantes](./img/hito5/movil-portada-visitante.png) | ![Mis intercambios](./img/hito5/movil-intercambios.png) |
| Portada para quien llega sin cuenta (M-01) | Lista de intercambios con estados con icono |

![Publicar con vista previa (escritorio)](./img/hito5/escritorio-publicar-vista-previa.png)

*Publicar un servicio en el escritorio: el formulario a la izquierda y, a la derecha, cómo se verá la tarjeta en el catálogo. El asistente de IA queda plegado como ayuda opcional (N-01 y N-02).*

Más capturas de escritorio: [portada de visitantes](./img/hito5/escritorio-portada-visitante.png), [acceso](./img/hito5/escritorio-login.png) y [mis intercambios](./img/hito5/escritorio-intercambios.png).

### 4.4. Resultados cuantitativos

Las mediciones se repitieron con los mismos scripts y en las mismas condiciones que la línea base (build de producción en local y la cuenta de evaluación). El detalle está en `docs/UX_UI_AUDIT_v2.md`, apartado 5, y en `docs/lighthouse/v2/RESUMEN.md`.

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

### 4.5. Lo que queda abierto

| ID | Qué falta | Severidad | Motivo |
| :--- | :--- | :---: | :--- |
| G-10 | Menú de cuenta en escritorio que agrupe perfil, moderación y cerrar sesión | 🟡 | Cambio de estructura de la barra; el contenido sí se simplificó (saldo en una línea e iconos) |
| M-03 | Chips para quitar filtros de uno en uno y salida «Pídelo en Busco ayuda» en el estado vacío | 🟡 | Ya existen «Filtros (n)» y «Limpiar filtros»; los chips quedan como mejora |
| P-04 | Enlace «Añade una biografía → Editar perfil» en el propio perfil público vacío | 🟢 | Menor; el contraste ya cumple |
| L-03 | «¿Has olvidado tu contraseña?» | 🟡 | Aplazado por decisión del proyecto, para estudiarlo junto con la gestión de cuentas |
| V2-01 a V2-03 | Hallazgos nuevos menores: zona táctil de los botones de ayuda en línea, «Ofrecerme →» en la petición propia y destino de «Cómo funciona» | 🟢 | Detectados en la v2; ver `UX_UI_AUDIT_v2.md`, apartado 4 |

**Validación manual pendiente**, fuera del alcance de las herramientas automáticas:

* prueba con un lector de pantalla real (VoiceOver y TalkBack);
* prueba en un dispositivo Android real;
* prueba con usuarios reales (por ejemplo, 5 participantes con tareas guiadas), que permitiría contrastar la evaluación experta.

---

## 5. Componentes y utilidades nuevos

| Fichero | Función |
| :--- | :--- |
| `src/components/Alert.tsx` | Avisos con el rol ARIA adecuado a su variante |
| `src/components/SubmitButton.tsx` | Botón de envío con estado pendiente (y `Spinner`) |
| `src/components/ConfirmButton.tsx` | Confirmación en dos pasos, en línea |
| `src/components/ServiceForm.tsx`, `FormField.tsx` | Formularios con `useActionState` y piezas comunes |
| `src/components/HoursExplainer.tsx` | Explicación de las horas en un `popover` nativo |
| `src/components/ExchangeTimeline.tsx` | Línea de pasos y «Próximo paso» del intercambio |
| `src/components/VisitorLanding.tsx`, `HomeHero.tsx`, `PasswordInput.tsx` | Portada de visitantes, cabecera con sesión y contraseña con «Mostrar» |
| `src/components/UniversityCombobox.tsx` | Combobox accesible de universidades |
| `src/components/PageShell.tsx`, `Footer.tsx` | Estructura común de página y pie |
| `src/components/BalanceSummary.tsx`, `CardHeader.tsx`, `StatusBadge.tsx`, `ModalityLabel.tsx`, `Skeletons.tsx` | Saldo compacto, cabecera de tarjeta, estados e iconos, modalidad y esqueletos |
| `src/lib/format.ts`, `hours-vocabulary.ts`, `exchange-steps.ts`, `exchange-status.ts` | Formato de números, vocabulario de las horas, pasos y estados del intercambio |
| `src/lib/service-form.ts`, `help-request-form.ts`, `workshop-form.ts`, `form-state.ts` | Validación pura de los formularios |
| `src/proxy.ts` | Portada de visitantes sin sesión |
| `scripts/audit-ux.mjs`, `scripts/lighthouse.mjs` | Medición reproducible de la interfaz |

---

## 6. Validación técnica

Comprobaciones ejecutadas al cerrar el hito sobre la rama `feat/hito5-ux-ui`:

| Comprobación | Resultado |
| :--- | :--- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run lint` | ✅ Sin errores ni avisos |
| `npm run build` | ✅ Build de producción correcto (24 páginas generadas) |
| `npm run check:mobile` | ✅ 88 comprobaciones (22 páginas × 4 anchos, de 320 a 1440 px): nada se sale de la pantalla ni provoca zoom en iOS. Quedan 4 avisos de zona táctil pequeña en botones de ayuda en línea (V2-01) |
| `npm run audit:ux` | ✅ 48 vistas: 0 fallos de contraste, 0 controles sin etiqueta, 0 sin nombre accesible y 0 sin foco visible |
| `npm run lighthouse` | ✅ Accesibilidad y buenas prácticas 100 en las 16 mediciones; rendimiento 100 en escritorio |
| Revisión manual a 390 px | ✅ Cada bloque se revisó en el móvil: hoja de filtros, barra «Solicitar», confirmaciones, formularios con error y teclado |

Todas las comprobaciones se hicieron sin modificar ni borrar datos de la base de datos: los formularios se probaron con errores de validación, y en las confirmaciones solo se pulsó el primer paso.
