# Auditoría UX/UI y de Accesibilidad — ChronoShare

> **Versión 1 (estado inicial, congelada).** Este informe recoge la interfaz antes del Hito 5 y no se modifica: solo se le añade el Anexo A con las mediciones de Lighthouse. El estado tras las mejoras se documenta, con el mismo método, en `docs/UX_UI_AUDIT_v2.md`.

**Fecha:** 8 de diciembre de 2026  
**Versión auditada:** rama `dev` (etiqueta `v0.4.0-hito4-revision-movil`), servida con `next dev` en `http://localhost:3000`  
**Alcance:** marketplace y filtros, ficha y edición de servicio, publicación, intercambios (listado y sala), perfil privado e historial, perfil público, y acceso y registro  
**Referencias:** 10 heurísticas de Nielsen, WCAG 2.2 (nivel AA) y buenas prácticas de diseño de interfaces con Tailwind CSS

---

## 0. Metodología

* **Inspección en navegador real (Chrome sin ventana, protocolo DevTools)** a **1440 × 900** (escritorio) y **390 × 844** (móvil con emulación táctil). Se revisaron **24 vistas por tamaño**: 9 sin sesión y 15 con la cuenta de evaluación `admin@gmail.com`. Se incluyeron estados concretos:
  * intercambio aceptado como proveedor;
  * reserva de taller;
  * intercambio completado como solicitante y como proveedor;
  * filtros combinados sin resultados;
  * búsqueda vacía;
  * errores de validación y de acceso.
* **Mediciones automáticas en cada vista:**
  * contraste de cada texto frente a su fondo real (convirtiendo los colores `oklch()` de Tailwind 4);
  * controles de formulario sin etiqueta asociada;
  * elementos sin nombre accesible;
  * indicador de foco;
  * estructura de encabezados y regiones;
  * texto de menos de 12 px.
* **Revisión del código** para confirmar las causas: clases repetidas, confirmaciones, estados de envío, páginas de error y formato de números.
* **Solo lectura:** no se pulsó ningún botón que cambie datos. El único formulario enviado fue el de inicio de sesión.

**Fuera de alcance:**
* pruebas con lector de pantalla real (VoiceOver o TalkBack);
* dispositivos Android reales (pendiente desde el Hito 4);
* consola de administración, tablón «Busco ayuda» y talleres, que solo se vieron de paso.

El botón flotante «N» que aparece en las capturas es el indicador de `next dev` y no existe en producción.

---

## 1. Resumen Ejecutivo

ChronoShare tiene una **base visual sólida y coherente**: paleta índigo y gris clara, tarjetas con bordes suaves y tipografía legible. Tras el Hito 4, además, **funciona bien en el móvil**: no hay desbordamientos, las zonas táctiles son de 44 px y hay barra inferior. Los problemas no están en el aspecto, sino en **tres frentes**:

1. **Prevención de errores y comunicación del estado.** Las acciones que afectan a otra persona y a sus horas («Cancelar intercambio», «Cancelar mi reserva», «Rechazar solicitud») se ejecutan **con un solo toque y sin confirmación**. En el móvil, además, nada las distingue como destructivas, porque el rojo solo aparece con *hover*. Los botones que lanzan acciones del servidor **no muestran que se están enviando**. Dentro de un intercambio, **nadie le dice al usuario cuál es el siguiente paso**.
2. **Lenguaje y modelo mental.** La pieza central del producto, las horas retenidas en garantía, se explica con la palabra técnica **«Escrow»** (18 textos visibles). Las horas se escriben de **cinco formas distintas** («1.0 horas», «2.0h», «1h», «1,5 h», «4,98 h»). Para quien llega por primera vez, **la portada no explica qué es ChronoShare** ni por qué merece la pena registrarse.
3. **Accesibilidad AA.**
   * El gris `text-slate-400` (36 usos) **no alcanza el contraste mínimo** (2,6:1 frente a 4,5:1).
   * **17 controles de formulario** tienen la etiqueta visible pero no asociada.
   * No hay avisos `role="alert"` ni regiones `aria-live`.
   * Los errores 404 y 500 muestran la **página por defecto de Next.js en inglés**.

Ninguno de estos problemas exige rediseñar: la mayoría se resuelve con componentes compartidos (`SubmitButton`, `ConfirmButton`, `formatHours`) y ajustes de clases.

### Puntuación global por áreas

| Área | Puntuación | Valoración |
| :--- | :---: | :--- |
| **Usabilidad** | **6 / 10** | Flujos completos y funcionales, pero sin confirmación de acciones destructivas, sin respuesta durante el envío y sin guía del siguiente paso. Jerga técnica («Escrow») |
| **Consistencia visual** | **7 / 10** | Paleta y componentes coherentes. Fallan el formato de las horas, los formularios de alta y edición (distintos para los mismos datos), los anchos de página y los estilos de encabezado |
| **Accesibilidad** | **5,5 / 10** | Zonas táctiles, letra de 16 px y nombres accesibles correctos. Fallan el contraste AA en el texto secundario, las etiquetas no asociadas, los anuncios de error, la jerarquía de encabezados y el foco poco visible en las casillas |
| **Responsive** | **8 / 10** | Sin desbordamientos de 320 a 1440 px y con navegación móvil completa. En el móvil, los filtros ocupan la primera pantalla y la acción principal de la ficha queda muy abajo |
| **Global** | **6,6 / 10** | Producto usable y bien acabado, con margen claro en prevención de errores, claridad del flujo de horas y accesibilidad AA |

### Escala de severidad

| Nivel | Significado |
| :--- | :--- |
| 🔴 **Crítica** | Puede causar una acción no deseada con efecto sobre las horas o sobre otra persona, o impide completar una tarea |
| 🟠 **Alta** | Confunde en un flujo crítico, incumple WCAG AA o perjudica claramente la primera impresión |
| 🟡 **Media** | Fricción, incoherencia o fallo de accesibilidad con solución alternativa |
| 🟢 **Mejora visual** | Pulido estético o de detalle |

### Resumen de hallazgos

| Pantalla / componente | 🔴 | 🟠 | 🟡 | 🟢 |
| :--- | :---: | :---: | :---: | :---: |
| Global (navegación, componentes y tokens) | 1 | 6 | 4 | 3 |
| Marketplace `/` y filtros | — | 2 | 3 | 1 |
| Ficha `/services/[id]` y edición | — | 1 | 4 | 1 |
| Publicación `/services/new` | — | — | 1 | 1 |
| Intercambios `/exchanges` y `/exchanges/[id]` | — | 1 | 3 | 2 |
| Perfil `/profile` y `/users/[id]` | — | — | 2 | 2 |
| Acceso y registro `/login` | — | 1 | 2 | — |
| **Total (41)** | **1** | **11** | **19** | **10** |

---

## 2. Hallazgos por Pantalla y Componente

### 2.1. Global: navegación, componentes compartidos y sistema de diseño

#### G-01 🔴 Acciones destructivas sin confirmación y sin aspecto de destructivas en el móvil

* **Problema detectado:** «Cancelar intercambio», «Cancelar mi reserva», «Rechazar solicitud» y «Cancelar» (en `/exchanges` y en `/exchanges/[id]`) son un `<form action={cancelExchange}>` con un único botón. **Un toque ejecuta la acción** y cambia las horas de las dos partes y el estado del intercambio. El botón es blanco con borde gris, y **el rojo solo aparece con `hover:`** (`hover:bg-red-50 hover:text-red-700`), así que en el móvil tiene el mismo aspecto que «Abrir sala / Chat». En la sala aparece arriba a la derecha, junto al título, en la posición donde se espera una acción principal.
* **Motivo / Principio UX afectado:** Nielsen n.º 5 (*Prevención de errores*) y n.º 3 (*Control y libertad del usuario*): no hay deshacer. Regla del proyecto: nada puede depender solo del *hover*. Afecta a una tercera persona, que recibe la cancelación sin haber hecho nada.
* **Cambio propuesto:** crear un componente `ConfirmButton` (cliente) en dos pasos y en línea, sin modales:
  * el primer toque muestra «¿Cancelar el intercambio? Se devolverán 1 h a Álvaro Serrano» con «Sí, cancelar» (`bg-red-600 text-white`) y «No» (`border border-slate-300`);
  * el segundo envía el formulario.

  El estilo destructivo debe verse siempre: `text-red-700 border-red-200 bg-white hover:bg-red-50`. En la sala, la acción se mueve al final de la tarjeta de estado o al pie de la página, junto a «¿Hay algún problema?».

#### G-02 🟠 Los botones de envío no muestran que la acción está en curso

* **Problema detectado:** ningún formulario con Server Action usa `useFormStatus` ni `useActionState` (solo `MarketplaceFilters`, `NotificationBell` y `ReputationSummary` gestionan un estado de carga). Al pulsar «Solicitar intercambio», «Publicar servicio», «Guardar cambios», «Enviar», «✅ Confirmar entrega y pagar» o «Entrar en ChronoShare», **el botón no cambia** hasta que llega la nueva página, lo que con conexión móvil lenta pueden ser varios segundos. El usuario repite el toque o cree que no ha funcionado. El servidor ya impide los dobles pagos (*compare-and-set*), pero la interfaz no lo transmite.
* **Motivo / Principio UX afectado:** Nielsen n.º 1 (*Visibilidad del estado del sistema*). WCAG 4.1.3 (*Mensajes de estado*).
* **Cambio propuesto:** crear un componente `SubmitButton` con `useFormStatus()`, que cuando el envío está pendiente:
  * aplique `disabled` y `aria-disabled`;
  * cambie el texto a «Enviando…» o «Guardando…»;
  * muestre un spinner (`animate-spin size-4 border-2 border-white/40 border-t-white rounded-full`);
  * use `disabled:opacity-60 disabled:cursor-wait`.

  Sustituir con él todos los `<button type="submit">` de formularios con `action`.

#### G-03 🟠 Jerga técnica «Escrow» en el concepto central del producto

* **Problema detectado:** el mecanismo que da confianza al banco de tiempo (las horas se reservan al solicitar y solo se pagan al confirmar) aparece como «Retenido (Escrow)», «Horas retenidas (Escrow)», «Retención Escrow», «Liberación Escrow» o «(2.0h ret.)». Son 18 textos visibles en la barra superior, `/exchanges`, `/profile` y el historial. Un estudiante no tiene por qué conocer el término, y la abreviatura «ret.» lo empeora.
* **Motivo / Principio UX afectado:** Nielsen n.º 2 (*Relación entre el sistema y el mundo real*) y n.º 10 (*Ayuda y documentación*). Más carga cognitiva justo en el punto donde se decide si confiar.
* **Cambio propuesto:**
  * Usar un vocabulario único y llano: **«Horas reservadas»** (en lugar de retenidas o Escrow), «Reserva de horas» / «Horas devueltas» en el historial y «3 h disponibles · 2 h reservadas» en la barra.
  * Añadir junto al saldo un botón «¿Qué es esto?» que abra un `popover` nativo (no un `title`, que depende del *hover*) con tres líneas: *«Al pedir un servicio reservamos sus horas. Solo se pagan cuando confirmas que se ha hecho. Si se cancela, vuelven a ti.»*
  * Mantener «Escrow» solo en la documentación técnica.

#### G-04 🟠 Contraste insuficiente del texto secundario (WCAG 1.4.3)

* **Problema detectado:** medido en todas las vistas:

  | Texto | Clase | Contraste | Mínimo | Dónde |
  | :--- | :--- | :---: | :---: | :--- |
  | Fechas, centros, «Ofrecido por», «Sobre mí», «o con correo», «(opcional)», «Desplegar» | `text-slate-400` (36 usos) | 2,5–2,6 : 1 | 4,5 : 1 | Tarjetas del marketplace, historial, reseñas, perfil público, acceso |
  | Cifras de horas retenidas y estrellas | `text-amber-600` | 3,1–3,2 : 1 | 4,5 : 1 | `/exchanges` (extracto), fichas, perfil público |
  | Cifras de horas ganadas | `text-emerald-600` | 3,7 : 1 | 4,5 : 1 | `/exchanges` (extracto) |
  | Insignia numérica de la barra inferior | blanco sobre `bg-amber-500` | 2,1 : 1 | 4,5 : 1 | Barra inferior, «Mis intercambios» |
  | Notas del reparto del taller y contador «5 movimientos» | `text-slate-500` sobre `violet-50` o `slate-100` | 4,3 : 1 | 4,5 : 1 | Sala de taller, perfil |

* **Motivo / Principio UX afectado:** WCAG 2.2 · 1.4.3 *Contraste (mínimo)*, nivel AA. Además, en el móvil al aire libre el gris claro de 11 px es prácticamente ilegible.
* **Cambio propuesto:** fijar como norma «el texto nunca más claro que `slate-500` sobre blanco, y `slate-600` si mide 12 px o menos»:
  * `text-slate-400` → `text-slate-500` (4,8 : 1), o `text-slate-600` en `text-xs` y `text-[11px]`. Reservar `slate-400` para iconos decorativos y bordes;
  * `text-amber-600` → `text-amber-700` (5 : 1);
  * `text-emerald-600` → `text-emerald-700` (5,5 : 1);
  * insignia: `bg-amber-500 text-white` → `bg-rose-600 text-white` (4,7 : 1), o bien `bg-amber-400 text-amber-950`;
  * notas sobre fondos tintados: `text-slate-600`.

#### G-05 🟠 Etiquetas visibles no asociadas a sus controles (WCAG 1.3.1 / 4.1.2)

* **Problema detectado:** 17 controles tienen un texto encima que parece su etiqueta, pero el `<label>` no está enlazado (falta `htmlFor`/`id`). Al tocar el texto no se activa el campo, y el lector de pantalla anuncia «cuadro de edición» sin nombre o lee el *placeholder*:
  * `/services/new`: asistente IA, título, descripción, categoría, duración y modalidad (6);
  * `/profile`: nombre, correo, biografía, filtro de universidad, universidad y centro (6);
  * registro: filtro de universidad, universidad, centro y comunidad no universitaria (4);
  * chat de la sala de intercambio (1, solo *placeholder*).
* **Motivo / Principio UX afectado:** WCAG 1.3.1 (*Información y relaciones*), 4.1.2 (*Nombre, función, valor*) y 3.3.2 (*Etiquetas o instrucciones*). Nielsen n.º 6 (*Reconocer antes que recordar*): el *placeholder* desaparece al escribir.
* **Cambio propuesto:** dar `id` a cada control y `htmlFor` a su `<label>`, siguiendo el patrón que ya usa `LoginForm`. En el chat, `<label htmlFor="chat-input" className="sr-only">Mensaje para {nombre}</label>`. El filtro de universidad se resuelve con G-PF-01.

#### G-06 🟠 Páginas 404 y de error por defecto de Next.js, en inglés

* **Problema detectado:** no existe `not-found.tsx`, `error.tsx` ni `global-error.tsx` en `src/app`. Un servicio eliminado o un enlace mal copiado (`/services/<id inexistente>`) muestra «**404 — This page could not be found.**», sin la barra de ChronoShare y sin forma de volver salvo el botón «Atrás».
* **Motivo / Principio UX afectado:** Nielsen n.º 9 (*Ayudar a reconocer, diagnosticar y recuperarse de errores*) y n.º 4 (*Consistencia*: cambio de idioma). WCAG 3.1.1 (*Idioma de la página*: el contenido en inglés está declarado `lang="es"`).
* **Cambio propuesto:** crear `src/app/not-found.tsx` y `src/app/error.tsx` (componente cliente con `reset()`), en castellano, con la `Navbar`, una ilustración ligera o un emoji grande (⏳), el texto «No encontramos esta página» o «Algo ha fallado» y los enlaces «Volver al marketplace» y «Mis intercambios». En las fichas, un `notFound()` personalizado: «Este servicio ya no está disponible».

#### G-07 🟠 Errores y avisos que no se anuncian (WCAG 4.1.3)

* **Problema detectado:** no hay ningún `role="alert"` ni `aria-live` en el proyecto. Los avisos de error (`⚠️ Credenciales incorrectas…`, `?error=` en edición y perfil) y de éxito («Perfil guardado») aparecen como un `<div>` normal. Además, los mensajes nuevos del chat y el contador de la campana no se anuncian.
* **Motivo / Principio UX afectado:** WCAG 4.1.3 (*Mensajes de estado*) y 3.3.1 (*Identificación de errores*).
* **Cambio propuesto:** crear un componente `Alert` (`variant: error | success | info`) que aplique `role="alert"` a los errores y `role="status"` a los éxitos, con estilos unificados (`rounded-xl border p-3.5 text-sm` más el color de cada variante). Poner `aria-live="polite"` en la lista del chat.

#### G-08 🟡 Formato de las horas incoherente

* **Problema detectado:** el mismo dato se escribe de cinco formas: «1.0 horas» (ficha), «2.0h» (barra y extracto), «2h · Ver» (tarjeta), «1,5 h · Ver» (talleres), «4,98 h» (reparto del taller). Hay 44 usos de `toFixed()` (punto decimal, formato inglés) frente a 19 de `Intl.NumberFormat('es-ES')` (coma).
* **Motivo / Principio UX afectado:** Nielsen n.º 4 (*Consistencia y estándares*) y n.º 2 (convención española de la coma decimal).
* **Cambio propuesto:** crear `formatHours(n)` en `src/lib/format.ts` con `Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })` y una regla única: **número, espacio y «h»** («1 h», «1,5 h», «0,34 h»). Sustituir todos los `toFixed(1)}h` y `horas`. «Horas» completo solo en frases («Se reservarán 2 horas de tu saldo»).

#### G-09 🟡 Indicador de foco débil e inconsistente (WCAG 2.4.7 / 2.4.11)

* **Problema detectado:** 37 controles usan `focus:outline-none` y lo sustituyen por un cambio de color del borde de 1 px (`slate-300` → `indigo-500`), apenas perceptible. Los botones y enlaces usan el contorno por defecto del navegador, que es distinto en cada uno. No hay ningún `focus-visible:` en el proyecto, ni un enlace «Saltar al contenido».
* **Motivo / Principio UX afectado:** WCAG 2.4.7 (*Foco visible*, AA), que se cumple de forma justa, y 2.4.13 (*Apariencia del foco*, AAA). WCAG 2.4.1 (*Evitar bloques*): con teclado hay que recorrer 10 enlaces de la barra en cada página.
* **Cambio propuesto:** definir un foco común en `globals.css`:
  ```css
  @layer base {
    :focus-visible { outline: 2px solid var(--color-indigo-600); outline-offset: 2px; border-radius: 0.5rem; }
  }
  ```
  En las casillas, cambiar `focus:outline-none focus:border-indigo-500` por `focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus:border-indigo-500`. Añadir `<a href="#main" className="sr-only focus:not-sr-only …">Saltar al contenido</a>` en el `layout` e `id="main"` en cada `<main>`.

#### G-10 🟡 Barra superior de escritorio saturada

* **Problema detectado:** a 1440 px la barra muestra 10 elementos con pesos parecidos: logo, Impacto, chip de saldo «⏱️ 3.0h disp. (2.0h ret.)», Mis intercambios, campana, Moderación, «+ Publicar», nombre, «Salir» (en gris claro) y separadores. El saldo usa abreviaturas y «Salir» compite con la navegación.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Diseño estético y minimalista*). Ley de Hick: más opciones, más tiempo para decidir.
* **Cambio propuesto:** en escritorio, reutilizar el menú de cuenta que ya existe en el móvil (`popover`): un botón con avatar e iniciales y saldo («3 h») que agrupe nombre, saldo completo, Mi perfil, Moderación y Cerrar sesión. En la barra quedan Impacto, Mis intercambios, campana y «+ Publicar».

#### G-11 🟡 Texto por debajo de 12 px

* **Problema detectado:** etiquetas de la barra inferior a 11 px, insignia numérica a 10 px, y metadatos de tarjeta («🏛️ Facultad…», «3 personas se han ofrecido») y del chat («Tú», nombre del remitente) en `text-[11px]`.
* **Motivo / Principio UX afectado:** legibilidad en el móvil. Junto con G-04, es el texto más difícil de leer de la app. WCAG 1.4.4 (*Cambio de tamaño del texto*): con zoom se recupera, pero no por defecto.
* **Cambio propuesto:** mínimo `text-xs` (12 px) en todo el texto informativo. Sustituir `text-[11px]` por `text-xs` y `text-[10px]` por `text-[11px] font-bold`, solo en la insignia numérica.

#### G-12 🟢 Anchos de contenedor dispares entre páginas

* **Problema detectado:** cada página elige su ancho: `max-w-2xl` (formularios), `max-w-3xl` (perfil), `max-w-4xl` (fichas y sala), `max-w-5xl` (administración) y `max-w-6xl` (marketplace y `/exchanges`). Al navegar, el borde izquierdo del contenido «salta», y a 1440 px el perfil queda como una columna estrecha con mucho espacio vacío.
* **Motivo / Principio UX afectado:** Nielsen n.º 4 (*Consistencia*). Ritmo y alineación visual.
* **Cambio propuesto:** tres anchos con nombre en `globals.css` (`@utility container-form { max-width: 42rem }`, `container-detail` 56rem y `container-list` 72rem) y un componente `PageShell` que fije el ancho, el padding (`px-4 py-8 sm:py-10`) y el «← Volver». En el perfil, a partir de `lg`, dos columnas: datos a la izquierda e insignias e historial a la derecha.

#### G-13 🟢 Emojis como iconos de interfaz

* **Problema detectado:** la navegación y los estados usan emojis (📊 🔔 ⏳ 💻 📍 🤝 ✅ 🏛️). Se ven diferentes en iOS, Android y Windows (Android no se ha probado), algunos lectores de pantalla los leen («gráfico de barras») y no siguen el color del texto ni el estado activo.
* **Motivo / Principio UX afectado:** Nielsen n.º 4 (*Consistencia*). WCAG 1.1.1 (*Contenido no textual*) cuando no llevan `aria-hidden`.
* **Cambio propuesto:** usar un conjunto de iconos SVG con `currentColor` (por ejemplo `lucide-react`, con importación de cada icono por separado) en la navegación, la barra inferior, los estados y las modalidades, siempre con `aria-hidden="true"`. Los emojis pueden quedarse en textos de tono cercano («¡Bienvenido! 🎉»).

#### G-14 🟢 Sin pie de página

* **Problema detectado:** ninguna página tiene `<footer>`. No hay un sitio estable para «Cómo funciona», el Impacto, el contacto o la autoría del TFM, y en escritorio las páginas cortas terminan de golpe.
* **Motivo / Principio UX afectado:** Nielsen n.º 10 (*Ayuda y documentación*). Credibilidad y confianza.
* **Cambio propuesto:** un `Footer` sencillo (`border-t border-slate-200 py-8 text-sm text-slate-600`) con Cómo funciona, Impacto, Insignias, Fondo Comunitario y «Proyecto TFM · Universidad…». En el móvil debe ir por encima del espacio de la barra inferior.

---

### 2.2. Marketplace `/` y filtros combinados

![Primera pantalla en el móvil](./img/ux-audit/movil-primera-pantalla.png)

#### M-01 🟠 La portada no explica qué es ChronoShare a quien llega por primera vez

* **Problema detectado:** sin sesión, la portada es el mismo catálogo que ve un usuario registrado, con un titular genérico («Marketplace de Talento y Tiempo»), un párrafo y el botón «Entrar / Registrarse». No explica:
  * qué es un banco de tiempo (una hora vale una hora, sea cual sea el servicio);
  * cómo funciona;
  * que al registrarse se reciben **5 h de regalo**;
  * que las horas están protegidas hasta completar el intercambio;
  * que hay una comunidad real detrás. Las cifras de `/impact` existen, pero no se muestran aquí.
* **Motivo / Principio UX afectado:** Nielsen n.º 2 (*Relación con el mundo real*: el concepto no es conocido) y n.º 10 (*Ayuda*). Primera impresión y conversión: es la primera pantalla que ve el tribunal.
* **Cambio propuesto:** una portada para visitantes, que se muestre solo sin sesión, encima del catálogo:
  1. **Hero** con propuesta de valor («Enseña lo que sabes, aprende lo que necesitas. Sin dinero: 1 hora = 1 hora.»), CTA principal «Crear cuenta y recibir 5 h» y secundario «Explorar servicios» (ancla al catálogo).
  2. **Cómo funciona** en tres pasos con icono: *Publica* → *Intercambia* (tus horas quedan reservadas) → *Confirma y cobra*.
  3. **Confianza:** horas reservadas hasta confirmar, reseñas verificadas, moderación y universidades del RUCT.
  4. **Cifras en vivo** de `/impact`: horas intercambiadas, miembros y universidades (`grid grid-cols-3`).

  Con sesión, el hero se reduce a una línea («Hola, Ana · 3 h disponibles») para dejar el catálogo arriba.

#### M-02 🟠 Móvil: los filtros ocupan la primera pantalla

* **Problema detectado:** a 390 × 844, antes del primer servicio aparecen el hero (≈ 230 px), las pestañas, 6 chips de categoría en dos filas, el buscador, la modalidad, la universidad y los atajos «Mi universidad» y «Mi campus». **El primer servicio empieza en torno a los 600 px**; sumada la barra inferior, en la primera pantalla no se ve ninguno completo.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 7 (*Flexibilidad y eficiencia*). El contenido, que es lo que el usuario busca, queda por debajo de las herramientas para filtrarlo.
* **Cambio propuesto:** por debajo de `lg`:
  * dejar visible solo el **buscador** y un botón «**Filtros (n)**», donde *n* es el número de filtros activos;
  * el botón abre una hoja inferior (`<dialog>` con `showModal()`, o `popover`) con `fixed inset-x-0 bottom-0 rounded-t-2xl max-h-[85dvh] overflow-y-auto` que contiene categorías, modalidad, universidad y centro, con «Ver N resultados» fijo abajo;
  * las categorías pueden quedarse como carrusel horizontal de una sola fila (`flex overflow-x-auto snap-x gap-2 -mx-4 px-4`);
  * con sesión, ocultar el párrafo del hero en el móvil (`hidden sm:block`).

#### M-03 🟡 Estado vacío con filtros: no dice qué filtrar de menos

* **Problema detectado:** con «Idiomas + Online + UCM + "ingl"» aparece «No se encontraron servicios con esos filtros» y «Ver todos los servicios» (que borra todo). No se ven juntos los filtros activos ni se puede quitar uno solo. «Limpiar filtros» es un enlace pequeño en la esquina derecha, en dos líneas en escritorio.
* **Motivo / Principio UX afectado:** Nielsen n.º 9 (*Recuperarse de errores*) y n.º 3 (*Control*: deshacer por partes). Nielsen n.º 6: el usuario tiene que recordar qué filtros puso.
* **Cambio propuesto:** encima de los resultados, una fila de **chips de filtros activos** con ✕ («Idiomas ✕ · Online ✕ · UCM ✕ · "ingl" ✕ · Limpiar todo»). El estado vacío debe sugerir el filtro que más restringe («Sin la universidad hay 3 resultados») y ofrecer la salida del producto: «¿No lo encuentras? **Pídelo en Busco ayuda**» → `/help-requests/new`.

#### M-04 🟡 Los atajos «Mi universidad» y «Mi campus» no indican su estado

* **Problema detectado:** los chips «🎓 Mi universidad (UCLM)» y «📍 Mi campus (Facultad de Enfermería de …)» tienen el mismo aspecto activos o no. No se sabe si son interruptores o accesos directos, y el nombre del campus aparece truncado.
* **Motivo / Principio UX afectado:** Nielsen n.º 1 (*Visibilidad del estado*). WCAG 4.1.2: los interruptores necesitan `aria-pressed`.
* **Cambio propuesto:** que sean conmutadores con `aria-pressed`, estilo activo `bg-indigo-600 text-white` y texto corto («Solo mi universidad» y «Solo mi campus»), con el nombre completo en la hoja de filtros.

#### M-05 🟡 Sin paginación: siempre se cargan todos los servicios

* **Problema detectado:** la consulta del catálogo no tiene `take`: se muestran los 30 servicios a la vez, lo que da una página de unos 9.800 px en el móvil. Con más uso real crecerá sin límite, en tiempo de carga y en desplazamiento.
* **Motivo / Principio UX afectado:** Nielsen n.º 7 (*Eficiencia*). Rendimiento percibido en el móvil.
* **Cambio propuesto:** paginación por `searchParams` (`?page=2`), con 12 elementos por página y un botón «Ver más servicios» (`w-full py-3 rounded-xl border`) que mantenga los filtros. Mostrar «Mostrando 12 de 30».

#### M-06 🟢 Tarjeta de servicio: el precio se mezcla con la acción y sobran metadatos

* **Problema detectado:** el botón «2h · Ver» junta precio y acción. Bajo el autor hay tres líneas de metadatos pequeños (nivel, universidad y centro, este último a 11 px en `slate-400`). Solo el botón y el nombre son pulsables.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*). Ley de Fitts: área pulsable pequeña en una tarjeta grande.
* **Cambio propuesto:** precio como insignia junto a la categoría («⏱ 2 h») y **la tarjeta entera como enlace**: `relative` en la tarjeta y `after:absolute after:inset-0` en el enlace del título. Metadatos en una línea: «Dolores Fuertes · UCM · ⭐ 4,0».

---

### 2.3. Ficha de servicio `/services/[id]` y edición `/services/[id]/edit`

#### S-01 🟠 Móvil: la acción principal queda muy por debajo de la primera pantalla

* **Problema detectado:** a 390 px, el orden es: etiquetas, título, descripción, valoraciones (con el resumen de IA y todas las reseñas), **coste y «Solicitar intercambio»**, y por último «Ofrecido por». El botón empieza en torno a los **1.050 px** de una página de 1.518 px: un usuario decidido tiene que desplazarse más de una pantalla para pedir el servicio.
* **Motivo / Principio UX afectado:** Nielsen n.º 7 (*Eficiencia*). Jerarquía visual: la acción principal debe ser visible o alcanzable siempre.
* **Cambio propuesto:** en el móvil, una **barra de acción fija** encima de la barra inferior: `lg:hidden fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] bg-white/95 backdrop-blur border-t px-4 py-3 flex items-center justify-between`, con «**1 h** · Tu saldo: 3 h» y el botón «Solicitar». Alternativa más sencilla: mover la tarjeta de coste justo después del título (`order-first lg:order-none`).

#### S-02 🟡 No se explica qué pasa con las horas al solicitar

* **Problema detectado:** junto al botón solo aparece «Tu saldo disponible: 3.0h». No se dice que la hora **se reserva** al pedir, que **se paga cuando el solicitante confirma** y que **vuelve si se cancela**. Es justo el momento en que el usuario decide si confía.
* **Motivo / Principio UX afectado:** Nielsen n.º 1 (*Visibilidad del estado*) y n.º 10 (*Ayuda en contexto*). Reduce la incertidumbre antes de comprometerse.
* **Cambio propuesto:** microtexto bajo el botón (`text-xs text-slate-600`): «Reservaremos 1 h de tu saldo. Solo se paga cuando confirmes que el servicio se ha hecho; si se cancela, vuelve a ti.», con enlace «¿Cómo funciona?» (ver G-03).

#### S-03 🟡 Jerarquía de encabezados rota y estilos mezclados

* **Problema detectado:** tras el `H1` se pasa directamente a `H3` («DESCRIPCIÓN DEL SERVICIO», «Valoraciones de Carlos Ruiz (2)», «OFRECIDO POR»). Unos encabezados van en mayúsculas pequeñas grises y otros en tipo de frase oscuro, sin criterio claro. «Ofrecido por» está en `slate-400` (2,6:1).
* **Motivo / Principio UX afectado:** WCAG 1.3.1 (*Información y relaciones*) y 2.4.6 (*Encabezados y etiquetas*). Nielsen n.º 4 (*Consistencia*).
* **Cambio propuesto:** `H2` para las secciones principales (Descripción, Valoraciones, Ofrecido por) con un único estilo, `text-base font-semibold text-slate-900`. Si se quiere un rótulo en mayúsculas, que sea un `<p>` con aspecto de sobretítulo (`text-xs font-semibold uppercase tracking-wide text-slate-600`).

#### S-04 🟡 La edición pierde lo escrito si la validación del servidor falla

* **Problema detectado:** `updateService` y `createService` validan en el servidor y, si algo falla, hacen `redirect(...?error=…)`. La página se recarga con los **datos guardados en la base de datos** (edición) o **vacía** (alta), así que **se pierde lo que el usuario había escrito**. En el alta, además, el mensaje es genérico («Por favor, revisa los datos del formulario») y no indica qué campo falla. Los atributos HTML (`required`, `minLength`) evitan la mayoría de casos, pero no todos (por ejemplo, una descripción de solo espacios).
* **Motivo / Principio UX afectado:** Nielsen n.º 9 (*Diagnosticar y recuperarse de errores*) y n.º 5 (*Prevención*). WCAG 3.3.1 (*Identificación de errores*) y 3.3.3 (*Sugerencias ante errores*).
* **Cambio propuesto:** pasar los formularios a `useActionState`: la acción devuelve `{ errors: { title?: string, … }, values }` en lugar de redirigir. Cada campo muestra su error debajo (`text-sm text-red-700`, `aria-invalid`, `aria-describedby`) y conserva su valor.

#### S-05 🟡 Los formularios de alta y edición son distintos para los mismos datos

* **Problema detectado:**

  | Campo | Alta (`/services/new`) | Edición (`/services/[id]/edit`) |
  | :--- | :--- | :--- |
  | Horas | `select` «Duración / Coste (horas)» con valores fijos | `input type=number` «Coste en horas (0.5h – 10h)» |
  | Modalidad | `select` | Tarjetas con `radio` |
  | Etiquetas | No asociadas (G-05) | Asociadas |
  | Orden | Título, descripción, categoría, horas, modalidad | Título, categoría, horas, modalidad, descripción |

* **Motivo / Principio UX afectado:** Nielsen n.º 4 (*Consistencia y estándares*). El usuario aprende un formulario dos veces.
* **Cambio propuesto:** extraer un componente `ServiceFields` compartido por las dos páginas, con un solo control por campo (recomendado: tarjetas `radio` para la modalidad y `select` de horas en pasos de 0,5) y el mismo orden.

#### S-06 🟢 «Síntesis de Reputación (Gemini IA)» aunque haya una sola reseña

* **Problema detectado:** el bloque de IA aparece con 1 o 2 reseñas, cuando no hay nada que resumir, y el rótulo habla de la tecnología («Gemini IA») en lugar del beneficio.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 2 (lenguaje del usuario).
* **Cambio propuesto:** mostrarlo solo con 3 o más reseñas y llamarlo «✨ Resumen de opiniones (generado con IA)».

---

### 2.4. Publicación `/services/new`

#### N-01 🟡 Tres formas de publicar con el mismo peso y un asistente IA que compite con el formulario

* **Problema detectado:** el formulario empieza con las pestañas «Ofrezco mi tiempo / Necesito ayuda / Organizo un taller» y, a continuación, un recuadro morado grande con el «Asistente de Redacción con Gemini». Por color y posición, el asistente parece el paso obligatorio, y el formulario real empieza por debajo de la primera pantalla en el móvil. El botón «✨ Autocompletar» desactivado tiene un contraste muy bajo (`bg-indigo-300`).
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 7 (*Flexibilidad*: el asistente es un acelerador y no debería ser el camino principal).
* **Cambio propuesto:** convertir el asistente en un `<details>` plegado: «✨ ¿Te ayudo a redactarlo? Descríbelo en una frase». Las etiquetas ya se tratan en G-05. Añadir un **contador de caracteres** en título y descripción (`text-xs text-slate-600 text-right`, «42 / 100»), porque los límites existen pero no se ven.

#### N-02 🟢 Faltan una vista previa de la tarjeta y una ayuda para fijar el precio en horas

* **Problema detectado:** el usuario no ve cómo quedará su anuncio en el catálogo ni tiene referencia de cuántas horas pedir.
* **Motivo / Principio UX afectado:** Nielsen n.º 6 (*Reconocer antes que recordar*) y n.º 10 (*Ayuda*).
* **Cambio propuesto:** en `lg`, una columna derecha con la tarjeta en vivo (el mismo `ServiceCard` del catálogo) y la nota «La mayoría de servicios cuestan entre 1 y 2 h».

---

### 2.5. Intercambios `/exchanges` y sala `/exchanges/[id]`

![Intercambio aceptado visto por el proveedor](./img/ux-audit/intercambio-aceptado.png)

#### X-01 🟠 Nadie le dice al usuario cuál es el siguiente paso

* **Problema detectado:** el estado se muestra solo como una insignia («🤝 Aceptado»). Ejemplos:
  * en un intercambio aceptado, **el proveedor** solo ve «Cancelar», la agenda y el chat. No sabe que ahora debe acordar la sesión y que **cobrará cuando el solicitante confirme la entrega**;
  * el solicitante sí tiene «✅ Confirmar entrega y pagar», pero no sabe cuándo debe pulsarlo;
  * en un intercambio **completado** sigue apareciendo «1.0 horas **en juego**», cuando ya se pagaron.
* **Motivo / Principio UX afectado:** Nielsen n.º 1 (*Visibilidad del estado del sistema*) y n.º 6 (*Reconocer antes que recordar*). Es el flujo crítico del producto, y es donde más se acumulan las dudas y las disputas.
* **Cambio propuesto:**
  1. Un componente `ExchangeTimeline` horizontal (vertical en el móvil) con los pasos **Solicitado → Aceptado → Sesión acordada → Completado**, marcando el actual (`aria-current="step"`).
  2. Un recuadro «**Próximo paso**» según rol y estado (`rounded-xl bg-indigo-50 border-indigo-100 p-4`). Por ejemplo, para el proveedor: «Acordad fecha y hora. Cuando Álvaro confirme que la sesión se ha hecho, recibirás **1 h**.» Para el solicitante: «Después de la sesión, pulsa **Confirmar entrega** para pagar 1 h a Álvaro.»
  3. Texto de las horas según estado: «1 h reservadas» (pendiente o aceptado), «1 h pagadas» (completado) y «1 h devueltas» (cancelado).

#### X-02 🟡 Tarjetas de `/exchanges`: la acción principal tiene poco peso y la destructiva está a la vista

* **Problema detectado:** cada tarjeta tiene «💬 Abrir sala / Chat» (gris, como secundario) y «Cancelar intercambio» (blanco, mismo tamaño) sin ningún orden de importancia. La tarjeta no es pulsable, no indica el siguiente paso ni los mensajes sin leer, y los completados ocupan tanto espacio como los activos.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 5 (*Prevención de errores*, ver G-01). Jerarquía visual.
* **Cambio propuesto:**
  * tarjeta entera como enlace a la sala, con una línea de «próximo paso» («Te toca: confirmar la entrega») y un contador de mensajes nuevos;
  * cancelar solo desde la sala (G-01);
  * agrupar en «**Requieren tu acción**», «En curso» y «Historial», este último plegado (`<details>`) o con «Ver completados».

#### X-03 🟡 Extracto de horas difícil de seguir

* **Problema detectado:** el extracto lista los asientos uno a uno («Retención Escrow −2.0h», «Horas gastadas −1.0h»…) sin relacionarlos entre sí: no se ve que una reserva acabó pagada o devuelta. Las cifras usan `amber-600` y `emerald-600`, con contraste insuficiente (G-04), y el signo depende del color y del símbolo «−» o «-».
* **Motivo / Principio UX afectado:** Nielsen n.º 2 (*Mundo real*: se parece a un extracto bancario, pero sin conceptos claros) y WCAG 1.4.1 (*Uso del color*).
* **Cambio propuesto:**
  * vocabulario de G-03 («Reserva de horas», «Pago», «Devolución», «Cobro»);
  * signo siempre explícito con el carácter «−» (U+2212);
  * cada asiento enlazado a su intercambio («→ Conversación en inglés»);
  * en el móvil, plegar el extracto por defecto con «Ver movimientos (5)».

#### X-04 🟡 Chat: sin etiqueta, sin anuncios y vacío con contraste bajo

* **Problema detectado:**
  * el campo de mensaje solo tiene *placeholder* (G-05);
  * los mensajes nuevos no se anuncian (G-07);
  * el estado vacío («Aún no hay mensajes…») está en `slate-400` (2,5:1);
  * «Tú» y el nombre del remitente van a 11 px.
* **Motivo / Principio UX afectado:** WCAG 1.3.1, 4.1.3 y 1.4.3.
* **Cambio propuesto:** `label.sr-only`, `aria-live="polite"` en la lista, `text-slate-600` en el estado vacío y `text-xs` en los remitentes. Mejor aún: que el estado vacío sugiera un primer mensaje («Propón día y hora, o pega un enlace de videollamada»).

#### X-05 🟢 La explicación completa del Fondo Comunitario se repite en cada reserva de taller

* **Problema detectado:** la sala de un taller muestra el bloque «💜 ¿Qué es el Fondo Comunitario?» con tabla de reparto (≈ 300 px), además del aviso del pago. Es útil la primera vez y ruido las siguientes.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*). Carga cognitiva.
* **Cambio propuesto:** dejar visible el resumen de una línea («Pagarás 2 h: 1,66 h para Irene y 0,34 h para el Fondo») y meter la tabla en un `<details>` «¿Por qué?».

#### X-06 🟢 El desplegable de incidencias dice «Desplegar»

* **Problema detectado:** el `summary` «⚠️ ¿Hay algún problema? Abrir incidencia o disputa» acaba en un «Desplegar» gris claro (2,6:1) que no aporta nada y no cambia al abrirse.
* **Motivo / Principio UX afectado:** Nielsen n.º 4 (convención de los desplegables) y WCAG 1.4.3.
* **Cambio propuesto:** sustituir «Desplegar» por un chevron SVG que gire al abrir (`group-open:rotate-180 transition-transform`, `aria-hidden`).

---

### 2.6. Perfil privado `/profile` (con historial) y perfil público `/users/[id]`

#### P-01 🟡 Elegir universidad requiere dos controles (registro y perfil)

* **Problema detectado:** para elegir universidad hay un campo «🔍 Filtrar universidad por nombre o siglas» (sin etiqueta) y, debajo, un `select` con 100 opciones que se reduce al escribir. Son dos controles para una sola decisión. En el móvil, el `select` nativo de 100 elementos es largo, y el filtro no se entiende si no se ve el `select`.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 7 (*Eficiencia*). Carga cognitiva: dos pasos para una elección.
* **Cambio propuesto:** un **único combobox accesible** (patrón ARIA 1.2 *combobox* con `listbox`) titulado «Universidad», que acepte siglas o nombre y muestre las coincidencias. Una alternativa sin JavaScript a medida es `<input list="universidades">` con `<datalist>` y validación del valor en el servidor. Componente compartido entre registro, perfil y filtros.

#### P-02 🟡 Móvil: las tres tarjetas de saldo ocupan la primera pantalla

* **Problema detectado:** en `/profile`, «Saldo disponible», «Horas retenidas (Escrow)» y «Reputación» se apilan en tarjetas de ancho completo (≈ 330 px en total). En `/exchanges`, las mismas cifras se muestran en dos columnas compactas.
* **Motivo / Principio UX afectado:** Nielsen n.º 4 (*Consistencia*) y n.º 8 (*Minimalismo*).
* **Cambio propuesto:** un componente `BalanceSummary` compartido, `grid grid-cols-3 gap-2` en el móvil (cifra `text-xl` y rótulo `text-xs`), usado en el perfil y en `/exchanges`.

#### P-03 🟢 El correo aparece desactivado sin explicar por qué

* **Problema detectado:** el campo «Correo electrónico» está gris y desactivado, sin ningún texto. El usuario puede pensar que es un error.
* **Motivo / Principio UX afectado:** Nielsen n.º 1 (*Visibilidad del estado*) y n.º 10 (*Ayuda*).
* **Cambio propuesto:** usar `readOnly` en lugar de `disabled` (se puede seleccionar y copiar, y se anuncia) y añadir la ayuda «El correo es tu usuario de acceso y no se puede cambiar» (`text-xs text-slate-600`).

#### P-04 🟢 Perfil público: estados vacíos poco aprovechados

* **Problema detectado:** «Todavía no ha conseguido ninguna insignia» y «Este usuario aún no ha añadido una biografía» aparecen en gris claro e itálica (2,6:1). En el perfil propio visto como público no hay forma de ir a completarlo.
* **Motivo / Principio UX afectado:** WCAG 1.4.3. Nielsen n.º 7 (*Atajos*).
* **Cambio propuesto:** `text-slate-600`, y cuando sea el perfil propio, enlaces de acción: «Añade una biografía → Editar perfil».

---

### 2.7. Acceso y registro `/login`

#### L-01 🟠 La página de acceso no tiene contexto, encabezado ni navegación

* **Problema detectado:**
  * `/login` no tiene `Navbar`, `<main>` ni `<h1>` (la medición devuelve 0 encabezados);
  * solo se puede salir pulsando el logotipo;
  * no explica qué se obtiene al registrarse: el «(+5h)» de la pestaña es la única pista;
  * en escritorio es una tarjeta pequeña en medio de una pantalla vacía.
* **Motivo / Principio UX afectado:** WCAG 1.3.1 y 2.4.6 (*Encabezados*) y 2.4.1 (sin regiones). Nielsen n.º 3 (*Control*: salida clara) y n.º 2. Conversión: es el paso donde más usuarios abandonan.
* **Cambio propuesto:**
  * `<main>` con `<h1>` dinámico («Entra en ChronoShare» o «Crea tu cuenta»);
  * enlace «← Volver al marketplace»;
  * en `lg`, dos columnas (`grid lg:grid-cols-2`): a la izquierda la propuesta de valor en tres viñetas (las de M-01: 5 h de regalo, horas protegidas, comunidad universitaria) y a la derecha el formulario.

#### L-02 🟡 Registro largo y sin ayudas para la contraseña

* **Problema detectado:** el registro pide 7 campos en una columna: nombre, correo, contraseña, filtro de universidad, universidad, centro y comunidad no universitaria. Los tres últimos son opcionales, pero tienen el mismo peso visual. La contraseña no tiene botón «Mostrar», y el requisito «(mín. 6 caracteres)» solo aparece en la etiqueta.
* **Motivo / Principio UX afectado:** Nielsen n.º 8 (*Minimalismo*) y n.º 5 (*Prevención de errores*: escribir mal la contraseña en el móvil). WCAG 3.3.2 (*Etiquetas o instrucciones*).
* **Cambio propuesto:**
  * agrupar la afiliación en un `<details>` «🎓 Añadir mi universidad (opcional)», o pedirla después del registro con un aviso en el perfil;
  * botón «Mostrar» en la contraseña (`type` alterno, `aria-pressed`);
  * requisito como ayuda asociada (`aria-describedby`).

#### L-03 🟡 El error de acceso no se anuncia ni orienta

* **Problema detectado:** «Credenciales incorrectas o usuario no encontrado» aparece como un recuadro sin `role="alert"` (G-07) y sin ninguna salida («¿Has olvidado tu contraseña?» no existe).
* **Motivo / Principio UX afectado:** Nielsen n.º 9 (*Recuperarse de errores*). WCAG 3.3.1 y 4.1.3.
* **Cambio propuesto:** usar el componente `Alert` con `role="alert"`, devolver el foco al campo de correo y añadir el enlace «¿Has olvidado tu contraseña?» con el flujo de recuperación de Supabase (`resetPasswordForEmail`).

---

## 3. Hoja de Ruta Priorizada

### Fase 1 — Quick wins (≈ 15 minutos cada uno)

Cambios de clases o atributos, sin lógica nueva. Juntos resuelven la mayoría de los fallos AA.

| # | Cambio | Hallazgos |
| :---: | :--- | :--- |
| 1 | `text-slate-400` → `text-slate-500` o `slate-600` en texto; `amber-600` → `amber-700`; `emerald-600` → `emerald-700`; insignia `bg-rose-600` | G-04, X-04, P-04 |
| 2 | `id` y `htmlFor` en los 17 controles; `label.sr-only` en el chat | G-05, X-04 |
| 3 | Estilo destructivo visible sin *hover* en los botones de cancelar (`text-red-700 border-red-200`) | G-01 (parcial) |
| 4 | `role="alert"` y `role="status"` en los recuadros de error y éxito; `aria-live` en el chat | G-07, L-03 |
| 5 | `<main>` y `<h1>` en `/login`; `H2` en lugar de `H3` en la ficha | L-01 (parcial), S-03 |
| 6 | Texto de las horas según el estado («reservadas», «pagadas», «devueltas») | X-01 (parcial) |
| 7 | `text-[11px]` → `text-xs` en metadatos y barra inferior | G-11 |
| 8 | Foco común `:focus-visible` en `globals.css` y enlace «Saltar al contenido» | G-09 |
| 9 | `not-found.tsx` y `error.tsx` en castellano | G-06 |
| 10 | «Desplegar» → chevron; correo `readOnly` con ayuda | X-06, P-03 |

### Fase 2 — Mejoras estructurales

Componentes compartidos y cambios de flujo. Cada punto es un bloque de trabajo de un hito.

| # | Cambio | Hallazgos | Impacto |
| :---: | :--- | :--- | :--- |
| 1 | `ConfirmButton` en dos pasos para cancelar o rechazar, movido fuera de la cabecera | G-01 | Evita cancelaciones accidentales |
| 2 | `SubmitButton` con `useFormStatus` en todos los formularios | G-02 | Respuesta inmediata y sin dobles toques |
| 3 | Vocabulario sin «Escrow» y explicación de las horas reservadas en un `popover` | G-03, S-02, X-03 | Comprensión del concepto central |
| 4 | **Portada para visitantes** (hero, cómo funciona, confianza y cifras en vivo) y `/login` en dos columnas | M-01, L-01 | Primera impresión y registro |
| 5 | `ExchangeTimeline` y recuadro «Próximo paso» por rol | X-01, X-02 | Claridad del flujo crítico; menos disputas |
| 6 | Filtros en hoja inferior en el móvil, chips de filtros activos y estado vacío con salida a «Busco ayuda» | M-02, M-03, M-04 | Contenido en la primera pantalla |
| 7 | Barra de acción fija en la ficha en el móvil | S-01 | Acción principal siempre alcanzable |
| 8 | `formatHours()` único | G-08 | Coherencia en toda la app |
| 9 | `ServiceFields` compartido y `useActionState` con errores por campo | S-04, S-05, N-01 | Sin pérdida de datos; un solo formulario |
| 10 | Combobox de universidad compartido | P-01, L-02 | Registro y perfil más cortos |
| 11 | Paginación del catálogo | M-05 | Rendimiento y desplazamiento |
| 12 | Menú de cuenta en escritorio | G-10 | Barra superior más limpia |

### Fase 3 — Refinamiento visual

| # | Cambio | Hallazgos |
| :---: | :--- | :--- |
| 1 | Tres anchos de página y componente `PageShell`; perfil en dos columnas en `lg` | G-12 |
| 2 | Iconos SVG (`currentColor`, `aria-hidden`) en lugar de emojis en la navegación y los estados | G-13 |
| 3 | Pie de página con Cómo funciona, Impacto y créditos del TFM | G-14 |
| 4 | Tarjeta de servicio entera pulsable, con el precio como insignia | M-06 |
| 5 | `BalanceSummary` compartido y compacto | P-02 |
| 6 | Asistente IA plegado, contador de caracteres y vista previa de la tarjeta | N-01, N-02 |
| 7 | Resumen de IA a partir de 3 reseñas y rótulo orientado al beneficio | S-06 |
| 8 | Explicación del Fondo plegada en la sala del taller | X-05 |
| 9 | Esqueletos de carga (`animate-pulse`) en lugar de «Cargando…» en los `Suspense` | — |
| 10 | Prueba en Android real y con lector de pantalla (VoiceOver y TalkBack) para validar todo lo anterior | — |

---

## 4. Lo que ya funciona bien

Para no perderlo en los cambios:

* **Responsive sólido:** sin desbordamientos de 320 a 1440 px, zonas táctiles de 44 px, casillas de 16 px (sin zoom en iOS) y zona segura del iPhone. Lo vigila `npm run check:mobile`.
* **Navegación móvil** con barra inferior y menú `popover` nativo, accesible por teclado y sin JavaScript propio.
* **Nombres accesibles:** ningún botón ni enlace sin nombre en las 48 vistas medidas.
* **Una sola `H1` por página** (salvo `/login`) y `lang="es"`.
* **Acceso y registro** con `autoComplete` correcto, de modo que el gestor de contraseñas funciona.
* **Estados vacíos** presentes en todos los listados (catálogo, chat, insignias y búsquedas), aunque mejorables.
* **Paleta coherente** y una identidad visual (índigo, gris y tarjetas `rounded-2xl`) que transmite orden y confianza.

---

## Anexo A. Mediciones con Lighthouse (línea base)

*Añadido al empezar el Hito 5. Complementa la inspección manual con una herramienta estándar y reproducible.*

### A.1. Primera medición, sobre el servidor de desarrollo

La primera ejecución se hizo desde la terminal sobre `next dev` (`npx lighthouse http://localhost:3000 --only-categories=accessibility,best-practices,performance`, Lighthouse 13.7.0, móvil). Se conserva en `docs/lighthouse/v1-dev/portada-mobile.json`.

| Categoría | Nota | Lectura |
| :--- | :---: | :--- |
| Accesibilidad | 92 | Fallan `color-contrast` y `target-size` |
| Buenas prácticas | 100 | Solo avisos informativos de cabeceras de seguridad (CSP, HSTS, COOP, anti-*clickjacking*), que se tratarán en el hito de seguridad |
| Rendimiento | 79 | **No representativo:** `next dev` sirve el código sin minificar y con las herramientas de desarrollo (950 ms de bloqueo, 540 KiB de JavaScript sin usar) |

Por eso la línea base se repitió sobre el build de producción.

### A.2. Línea base sobre el build de producción

Medida con `npm run lighthouse` (`scripts/lighthouse.mjs`) sobre `next start`:
* 8 páginas, 4 públicas y 4 con la cuenta de evaluación;
* móvil (Moto G Power emulado, 4G lenta, CPU ×4) y escritorio;
* 3 pasadas por combinación, tomando la mediana por rendimiento.

Tabla completa e informes JSON en `docs/lighthouse/v1/` (`RESUMEN.md`).

| Página | Rendimiento móvil | Rendimiento escritorio | Accesibilidad | Buenas prácticas | Auditorías de accesibilidad que fallan |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Portada (`/`) | 94 | 100 | 92 | 100 | `color-contrast`, `target-size` |
| Acceso (`/login`) | 95 | 100 | 94 | 100 | `color-contrast`, `landmark-one-main` |
| Ficha de servicio | 90 | 100 | 93 | 100 | `color-contrast`, `heading-order` |
| Perfil público | 77 | 100 | 95 | 100 | `color-contrast` |
| Inicio con sesión | 88 | 100 | 92 | 100 | `color-contrast`, `target-size` |
| Intercambios | 81 | 100 | 95–96 | 100 | `color-contrast` |
| Sala de intercambio | 77 | 100 | 96 | 100 | `color-contrast` |
| Mi perfil | 89 | 100 | **85** | 100 | `color-contrast`, `label`, `select-name` |

### A.3. Relación con los hallazgos del informe

| Auditoría de Lighthouse | Qué detecta | Hallazgo |
| :--- | :--- | :--- |
| `color-contrast` (8 de 8 páginas) | `text-slate-400` sobre blanco: 2,63:1 (centro de cada tarjeta, «O CON CORREO», biografía vacía, «Desplegar»); 2,51:1 en el aviso de chat vacío | G-04 |
| `label`, `select-name` (Mi perfil) | Nombre, correo y los dos desplegables de universidad y centro sin etiqueta asociada | G-05, P-01 |
| `landmark-one-main` (Acceso) | `/login` no tiene región `main` | L-01 |
| `heading-order` (Ficha de servicio) | Un `h3` de sección salta niveles de encabezado | **Nuevo (S-07)** |
| `target-size` (Portada) | La zona táctil ampliada del nombre del autor (`tap-area`) **pisa** los botones de insignia 🌟/📣 de debajo: el hueco seguro es de 16,6 px (mínimo 24 px, WCAG 2.5.8) | **Nuevo (M-07)**. Lo introdujo el Hito 4 y no lo detectaba `check:mobile`, que desde ahora avisa de estos solapes |
| `identical-links-same-purpose` (informativa) | Varios enlaces «2h · Ver» con el mismo texto llevan a servicios distintos | **Nuevo (M-08)** |
| Diagnóstico de tamaño del DOM | El desplegable de universidades tiene 101 opciones | Refuerza P-01 |

Los tres hallazgos nuevos se incorporan al Hito 5:
* **M-07 🟠** Zonas táctiles que se solapan.
* **S-07 🟡** Orden de encabezados de la ficha.
* **M-08 🟢** Nombre accesible igual en enlaces distintos.

El rendimiento en escritorio ya es de 100. En móvil, las páginas más pesadas (perfil público y sala de intercambio, 77) quedan como referencia para comprobar que las mejoras de interfaz no lo empeoran.

