<img src="./public/logo.svg" alt="" width="96">

# ChronoShare — Banco de Tiempo Universitario

**ChronoShare** es una plataforma web de intercambio colaborativo de conocimientos, habilidades y ayuda entre estudiantes universitarios, donde la única moneda de cambio es el **tiempo** (`1 hora prestada = 1 hora recibida`).

Desarrollado como Trabajo Fin de Máster (TFM) con **Next.js (App Router)**, **TypeScript**, **Prisma ORM**, **PostgreSQL (Supabase)** y **Tailwind CSS**.

**Versión publicada:** https://banco-tiempo-tfm.vercel.app

---

## 🚀 Funcionalidades Principales

### Hito 1 — Núcleo Transaccional y Reputación
* **Catálogo de servicios:** Publicación y exploración de ofertas académicas, idiomas, tecnología, hogar y otros servicios (`ONLINE` o `IN_PERSON`), con control de estado (`ACTIVE` / `PAUSED`).
* **Sistema de custodia (*Escrow*) atómico:** Al solicitar un intercambio, las horas se retienen de forma transaccional (`availableHours` → `heldHours`) hasta que el servicio se completa o cancela, evitando doble gasto o saldos negativos.
* **Gestión de ciclo de vida de intercambios:** Flujo completo de estados (`PENDING` → `ACCEPTED` → `COMPLETED` / `CANCELLED`), con chat interno contextual por intercambio.
* **Reputación bidireccional verificada:** Sistema de valoraciones (1 a 5 estrellas y comentario) habilitado únicamente tras completar un intercambio real entre las partes.

### Hito 2 — Identidad Universitaria, OAuth y Trazabilidad
* **Catálogo oficial RUCT integrado:** Base de datos normalizada con **100 universidades** y **2.130 centros/facultades** oficiales de España.
* **Autenticación federada con Google OAuth:** Registro e inicio de sesión en un clic mediante Supabase Auth, con creación automática de perfil en PostgreSQL, bono de bienvenida de **+5.0 horas** y *onboarding* guiado.
* **Libro mayor de movimientos de tiempo:** Historial auditado en `/profile` con todos los asientos contables del usuario (`WELCOME_BONUS`, `ESCROW_HOLD`, `ESCROW_RELEASE`, `INCOME`, `EXPENSE`).
* **Marketplace con filtrado jerárquico:** Búsqueda combinada por texto, categoría, modalidad, universidad y centro/campus, además de accesos rápidos personalizados (*«🎓 Mi universidad»* y *«📍 Mi campus»*).
* **Perfil público de estudiante (`/users/[id]`):** Ficha pública con afiliación académica, biografía, servicios activos y reseñas verificadas recibidas.
* **Edición completa de servicios (`/services/[id]/edit`):** Modificación autenticada y validada en servidor de anuncios propios.
* **Indicador de actividad pendiente en `Navbar`:** Contador dinámico en tiempo real de solicitudes pendientes de respuesta, intercambios en curso y valoraciones pendientes.

### Hito 3 — Comunicación, Moderación y Comunidad
* **Notificaciones in-app en tiempo real:** Campana en `Navbar` con actualización instantánea mediante Supabase Realtime, emitidas en la misma transacción que la operación que las origina.
* **Agenda de intercambios:** Programación de fecha, botón *«Añadir a Google Calendar»* y descarga de evento estándar `.ics` (RFC 5545).
* **Sistema de disputas:** Cualquiera de las partes puede abrir una incidencia que congela el Escrow hasta la revisión de un moderador.
* **Consola de moderación (`/admin/disputes`):** Solo para el rol `ADMIN`, con resolución atómica en tres vías: reembolso al solicitante, liberación al proveedor o reparto 50/50.
* **Recordatorio de 72 h:** Las solicitudes pendientes más de 72 h **no caducan**; se mantienen en Escrow y se avisa una sola vez a ambas partes (decisión de diseño).
* **Tablón de demanda inversa («Busco ayuda»):** Pestaña propia en el marketplace donde se publica lo que se necesita y las horas que se ofrecen. La comunidad se ofrece, el autor elige y la aceptación crea un intercambio con Escrow en una única transacción atómica.
* **Dashboard público de impacto (`/impact`):** Cifras anónimas de horas intercambiadas, masa de horas en circulación y retenida (con comprobación de que no se pierden horas), actividad por categoría y mes, y ranking de universidades y centros RUCT con umbral de privacidad.
* **Insignias verificables:** *Mentor Estrella*, *Polivalente* y *Embajador de Campus*. Se calculan en cada consulta a partir de la actividad real (nunca se guardan) y se muestran con sus pruebas en los perfiles. Cómo conseguirlas se explica en `/impact#insignias`.
* **Talleres grupales y Fondo Comunitario:** Sesiones 1-a-N con fecha y plazas (pestaña «👥 Talleres»). Cada asistente paga la duración; el ponente cobra como máximo 2,5 veces esa duración y el resto va al **Fondo Comunitario**, una bolsa común de horas con saldo público en `/impact#fondo-comunitario`. Reserva de plazas sin sobreventa ante peticiones simultáneas.
* **Denuncias de contenido y auditoría:** Cualquier usuario puede denunciar un servicio o una petición; moderación los retira sin borrarlos (`/admin/reports`). La consola `/admin/audit` reconcilia el saldo de cada usuario con su libro de movimientos.
* **Row Level Security:** RLS activado en todas las tablas; la API pública de Supabase no tiene acceso a los datos (`prisma/sql/enable-rls.sql`). La única excepción es leer los avisos propios, que usa la campana en tiempo real (Hito 11).
* **Control de concurrencia:** Las operaciones con horas usan transiciones de estado condicionadas (*compare-and-set*) que impiden dobles pagos o saldos negativos ante peticiones simultáneas.

### Hito 4 — Revisión Móvil Completa
* **Navegación móvil:** Por debajo de 1024 px, menú ☰ con la cuenta, la moderación y el cierre de sesión (API nativa `popover`) y barra inferior fija con Inicio, Intercambios, Publicar, Impacto y Perfil, que respeta la zona segura del iPhone.
* **Uso con el dedo:** Zonas táctiles de 44 px (utilidades `tap` y `tap-area`), letra de 16 px en las casillas para evitar el zoom de iOS, autocompletado en el acceso, teclado de búsqueda y teclado decimal.
* **Revisión página a página** a 320, 360, 390 y 768 px, incluidas las pantallas con sesión y la consola de administración, y nada que dependa solo del *hover*.
* **Comprobación automática (`npm run check:mobile`):** Recorre la app en Chrome headless a varios anchos y detecta desbordamientos, casillas que provocan zoom y zonas táctiles pequeñas.
* **Datos demo del administrador (`npm run seed:demo-admin`):** Actividad aditiva para la cuenta de evaluación (chat, solicitud recibida, reseña, reserva de taller y una disputa que resolver).

### Hito 5 — Evaluación Heurística y Refinamiento de la Interfaz
* **Auditoría UX/UI con método reproducible:** 44 hallazgos según las heurísticas de Nielsen y WCAG 2.2 AA ([v1](./docs/UX_UI_AUDIT.md), congelada) y repetición con el mismo método tras las mejoras ([v2](./docs/UX_UI_AUDIT_v2.md)): 40 resueltos, 3 parciales y 1 pendiente. Lighthouse de 8 páginas en móvil y escritorio (`npm run lighthouse`) y medición de 24 vistas por tamaño (`npm run audit:ux`).
* **Accesibilidad AA:** contraste, etiquetas asociadas, avisos anunciados (`role="alert"`, `aria-live`), foco visible, «Saltar al contenido» y páginas 404/500 en castellano.
* **Acciones seguras:** confirmación en dos pasos para cancelar o rechazar, botones que muestran el envío y formularios que no pierden lo escrito (`useActionState`, errores por campo).
* **Lenguaje llano:** sin «Escrow» en la interfaz («horas reservadas»), un único formato de horas («1,5 h») y explicación en contexto.
* **Intercambio guiado:** línea de pasos y recuadro «Próximo paso» según el rol; `/exchanges` agrupado por lo que requiere acción.
* **Portada para visitantes** (servida con `proxy.ts`), acceso en dos columnas y, en el móvil, filtros en hoja inferior, «Ver más», barra fija «Solicitar» y buscador accesible de universidades.
* **Pulido visual:** tres anchos de página comunes, pie de página, tarjetas enteras pulsables, vista previa del anuncio al publicar, esqueletos de carga e iconos SVG.

### Hito 6 — Privacidad, Confianza y Credenciales
* **RGPD:** Política de Privacidad, Condiciones de Uso y Política de Cookies (`/privacy`, `/terms`, `/cookies`); consentimiento obligatorio al registrarse y en el primer acceso con Google (`/bienvenida`).
* **Control de los propios datos:** exportación completa en JSON y **borrado de la cuenta** que anonimiza los datos personales sin tocar el libro mayor y da de baja al usuario en Supabase Auth.
* **Cierre presencial con QR:** quien presta el servicio muestra un QR (o un código de 6 cifras) válido 15 minutos; al escanearlo, el intercambio se cierra y paga en una sola transacción y queda «Confirmado en persona». Secretos guardados con hash y límite de intentos.
* **Pasaporte de Competencias:** PDF con las horas prestadas por categoría, la valoración y un código verificable públicamente en `/verify`.
* **Acceso más cómodo:** «Recordar mi correo» (desmarcada por defecto) y compatibilidad con gestores de contraseñas.
* **Pendiente:** todo lo que necesita enviar correos (verificación del correo universitario, enlace mágico y «¿Has olvidado tu contraseña?»). Ver [`docs/HITO6.md`](./docs/HITO6.md#8-pendiente-lo-que-necesita-correo).

### Hito 7 — Agilidad, Conexión y Comunidad
* **Transferir horas:** de 0,5 a 3 h a otra persona, con motivo y un máximo de 3 h cada 24 horas, en una transacción auditada por el libro mayor.
* **«Disponible hoy»:** aviso temporal en el perfil, etiqueta en los anuncios y filtro en el catálogo.
* **Ideas de servicio en 1 clic:** tres propuestas según el perfil, con Gemini o con ideas de reserva si tarda o falla.
* **Propuesta rápida de horario:** de 1 a 3 huecos en el chat; aceptar uno fija la fecha del intercambio.
* **Recomendaciones y cadena de 3 personas:** quién puede ayudarte y círculos de ayuda entre tres estudiantes, con motivos visibles.
* **Avisos por Telegram:** aceptar, rechazar o elegir hora desde el chat, sin dar el teléfono, con horas de silencio y resumen semanal.
* **Pendiente:** comprobar a mano las acciones con el bot real y, al desplegar, registrar el webhook y programar el resumen. Ver [`docs/HITO7.md`](./docs/HITO7.md#8-pendiente).

### Hito 8 — Rediseño Visual y Nueva Identidad
* **Identidad propia:** logo, colores con nombre, tipografía Plus Jakarta Sans servida por la aplicación e iconos SVG en lugar de emojis.
* **Todas las pantallas rediseñadas** con piezas comunes: portada con buscador y monedero de horas, fichas con el coste en la cabecera, zona personal, formularios, administración y PDF del pasaporte.
* **Menú de cuenta** en escritorio, que descarga la barra superior.
* **Mediciones v3:** 0 fallos de contraste, etiquetas y foco en 48 vistas, Lighthouse 100 en accesibilidad y ningún salto de página al cargar. Ver [`docs/HITO8.md`](./docs/HITO8.md).

![Inicio con sesión](./docs/img/hito8/escritorio-inicio.png)

### Hito 9 — Pruebas Automáticas
* **230 pruebas con `npm test`**, sobre una base de datos PostgreSQL 17 propia en Docker que se crea y se borra sola: nunca tocan Supabase ni envían nada a Telegram o a Gemini.
* **Las horas, protegidas:** cada operación que mueve horas comprueba al final que el libro mayor cuadra, y las dobles pulsaciones y peticiones simultáneas tienen su propia prueba.
* **Tres fallos encontrados y corregidos**, entre ellos dos textos de una cuenta borrada que quedaban en avisos de otras personas.
* **GitHub Actions** ejecuta tipos, lint y pruebas al subir a `dev`. Ver [`docs/HITO9.md`](./docs/HITO9.md).

### Hito 10 — Recuperar la Contraseña por Correo
* **«¿Has olvidado tu contraseña?»** en el acceso: llega un enlace por correo, se elige una contraseña nueva y se cierran todas las sesiones.
* **La solución más sencilla que funciona:** el correo lo envía Supabase Auth con una cuenta de Gmail conectada por SMTP, sin servicios de pago ni dominio propio.
* **Seguro por defecto:** la respuesta es igual exista o no la cuenta, el enlace caduca en una hora y solo sirve una vez, y las cuentas borradas no reciben nada.
* **10 pruebas nuevas** (240 en total). Configuración paso a paso en [`docs/HITO10.md`](./docs/HITO10.md).

### Hito 11 — Revisión de Seguridad
* **Tres fallos corregidos:** la campana no recibía los avisos en tiempo real, el resumen de opiniones con IA se podía pedir sin sesión y la disputa de una plaza de taller pagaba al ponente sin el reparto con el Fondo Comunitario.
* **Protecciones nuevas:** cabeceras de seguridad, longitud máxima de los textos en el servidor, tiempos máximos para Gemini y límites de uso por persona (IA, chat, denuncias y publicaciones).
* **Permisos revisados** en las 49 acciones y las 10 rutas, ningún secreto en el navegador y `npm audit` sin avisos.
* **34 pruebas nuevas** (274 en total). Ver [`docs/HITO11.md`](./docs/HITO11.md).

### Hito 12 — Despliegue y Versión Final
* **Publicada en Vercel** desde la rama `main`: https://banco-tiempo-tfm.vercel.app
* **Tareas programadas** con Vercel Cron: recordatorio diario de solicitudes pendientes y resumen semanal por Telegram.
* **Bot de Telegram por webhook** en producción, con `npm run telegram:webhook` para registrarlo o quitarlo.
* **Comprobado en producción:** acceso con correo y con Google, recuperación de la contraseña, campana en tiempo real, bot, cabeceras de seguridad y rutas protegidas. Ver [`docs/HITO12.md`](./docs/HITO12.md).

---

## 🌐 Despliegue

La aplicación se publica en **Vercel**, que despliega automáticamente cada cambio en la rama `main`. La base de datos, la autenticación y el tiempo real están en **Supabase**. Las variables de entorno de producción, las *Redirect URLs* de Supabase, las tareas programadas y el webhook de Telegram se explican paso a paso en [`docs/HITO12.md`](./docs/HITO12.md).

---

## ✉️ Mejoras posibles del correo

El correo se ha resuelto de la forma más sencilla posible: solo se envía el enlace para recuperar la contraseña, a través de Supabase Auth y una cuenta de Gmail. Quien quiera mejorarlo tiene estas opciones, explicadas en [`docs/HITO10.md`](./docs/HITO10.md#7-mejoras-posibles-del-correo):

* Verificación del correo universitario con un código (OTP).
* Acceso con enlace mágico, sin contraseña.
* Confirmación del correo al registrarse.
* Un proveedor de correo con dominio propio (Resend, Brevo, Amazon SES…), para no depender del límite de Gmail ni caer en «no deseado».
* Avisos de la aplicación por correo, con opción de darse de baja.
* Plantillas con la identidad visual de ChronoShare.

---

## 🛠️ Stack Tecnológico

* **Frontend & Fullstack Framework:** Next.js 16 (App Router, Server Components, Server Actions) + React 19 + TypeScript
* **Estilos:** Tailwind CSS
* **Base de Datos y ORM:** PostgreSQL + Prisma ORM
* **Autenticación:** Supabase Auth (Email/Password + Google OAuth 2.0 con PKCE), con recuperación de la contraseña por correo (SMTP de Gmail)
* **Tiempo real:** Supabase Realtime (notificaciones in-app)
* **Pruebas:** Vitest con una base de datos PostgreSQL 17 en Docker, y GitHub Actions
* **Despliegue:** Vercel (con Vercel Cron) y Supabase

---

## 📁 Estructura del Proyecto

```text
├── docs/
│   ├── HITO2.md                  # Memoria técnica detallada del Hito 2
│   ├── HITO3.md                  # Memoria técnica del Hito 3
│   ├── HITO4.md                  # Memoria técnica del Hito 4 (revisión móvil)
│   ├── HITO5.md                  # Memoria técnica del Hito 5 (evaluación heurística y refinamiento de la interfaz)
│   ├── HITO6.md                  # Memoria técnica del Hito 6 (RGPD, cierre con QR y Pasaporte de Competencias)
│   ├── HITO7.md                  # Memoria técnica del Hito 7 (transferencias, horarios, recomendaciones y Telegram)
│   ├── HITO8.md                  # Memoria técnica del Hito 8 (rediseño visual y nueva identidad)
│   ├── HITO9.md                  # Memoria técnica del Hito 9 (pruebas automáticas)
│   ├── HITO10.md                 # Memoria técnica del Hito 10 (recuperar la contraseña por correo)
│   ├── HITO11.md                 # Memoria técnica del Hito 11 (revisión de seguridad)
│   ├── HITO12.md                 # Memoria técnica del Hito 12 (despliegue y versión final)
│   ├── UX_UI_AUDIT.md            # Auditoría UX/UI v1 (estado inicial, congelada)
│   ├── UX_UI_AUDIT_v2.md         # Auditoría UX/UI v2 (tras el Hito 5, mismo método)
│   ├── UX_UI_AUDIT_v3.md         # Mediciones v3 (tras el rediseño del Hito 8)
│   ├── lighthouse/               # Informes Lighthouse v1, v2 y v3 con su RESUMEN.md
│   ├── ux-audit/                 # Mediciones de las 24 vistas por tamaño (v1, v2 y v3)
│   ├── planificacion/            # Especificación de los hitos 6 y 7, y planes de los hitos 8 y 9
│   ├── diseno/                   # Guía, maqueta y logo del rediseño (Hito 8)
│   └── img/                      # Capturas (hito4 a hito10 y auditoría)
├── prisma/
│   ├── schema.prisma             # Esquema relacional (User, University, CampusCenter, Service, Exchange, Transaction, Review, Notification, Dispute, HelpRequest, HelpOffer, Report, Workshop, CompetencyCertificate)
│   ├── seed-ruct.ts              # Script de carga del catálogo oficial RUCT
│   ├── seed-demo.ts              # Datos de demostración solo aditivos (npm run seed:demo)
│   ├── seed-demo-workshops.ts    # Talleres de demostración solo aditivos (npm run seed:demo-workshops)
│   ├── seed-demo-admin.ts        # Actividad demo de la cuenta de evaluación, solo aditiva (npm run seed:demo-admin)
│   ├── seed-demo-borrado.ts      # Cuenta desechable para probar el borrado (npm run seed:demo-borrado)
│   ├── seed-demo-checkin.ts      # Intercambio presencial para probar el QR (npm run seed:demo-checkin)
│   ├── seed-demo-certificado.ts  # Pasaporte de la cuenta de evaluación (npm run seed:demo-certificado)
│   ├── seed-demo-{transferencias,disponible-hoy,horarios,cadena}.ts # Datos demo del Hito 7 (npm run seed:demo-…)
│   ├── backfill-privacy-consent.ts # Consentimiento de las cuentas anteriores al Hito 6 (aditivo)
│   ├── fix-ledger-seed-inicial.ts  # Asiento de reserva que faltaba en el script inicial (aditivo)
│   └── sql/enable-rls.sql        # Activación idempotente de Row Level Security
├── scripts/
│   ├── check-mobile.mjs          # Comprobación automática de la interfaz en móvil (npm run check:mobile)
│   ├── telegram-poll.ts          # Bot de Telegram en local, sin webhook (npm run telegram:poll)
│   ├── telegram-simulate.ts      # Simulador de Telegram sin bot (npm run telegram:simulate)
│   ├── telegram-webhook.ts       # Registrar, consultar o quitar el webhook del bot (npm run telegram:webhook)
│   ├── audit-ux.mjs              # Medición de accesibilidad de 24 vistas (npm run audit:ux)
│   └── lighthouse.mjs            # Lighthouse de 8 páginas, móvil y escritorio (npm run lighthouse)
├── tests/                        # Pruebas automáticas (npm test): lógica, intercambios, comunidad, moderación, Telegram y seguridad
│   ├── global-setup.ts           # Crea y borra la base de datos PostgreSQL 17 de pruebas en Docker
│   └── helpers/                  # Sesión simulada, datos de prueba y comprobación del libro mayor
├── .github/workflows/pruebas.yml # Tipos, lint y pruebas en GitHub Actions al subir a dev
└── src/
    ├── app/
    │   ├── admin/                # Consola ADMIN: disputas, denuncias (reports) y auditoría del libro mayor (audit)
    │   ├── api/cron/             # Recordatorio de 72 h y resumen semanal de Telegram (protegidos con CRON_SECRET)
    │   ├── api/telegram/webhook/ # Mensajes y botones de Telegram (cabecera secreta)
    │   ├── api/certificates/     # PDF del Pasaporte de Competencias (solo su titular)
    │   ├── api/exchanges/        # Exportación de la sesión a calendario (.ics)
    │   ├── api/notifications/    # Estado de notificaciones del usuario (fallback de tiempo real)
    │   ├── api/profile/export/   # Exportación de mis datos (RGPD)
    │   ├── api/universities/     # Endpoints REST para selectores en cascada de centros RUCT
    │   ├── auth/callback/        # Gestión de callback OAuth y provisión de nuevos usuarios
    │   ├── bienvenida/           # Primer acceso con Google: aceptar la privacidad o cancelar el registro
    │   ├── impact/               # Dashboard público de impacto y explicación de las insignias
    │   ├── help-requests/        # Tablón «Busco ayuda»: alta, ficha, ofertas y aceptación atómica
    │   ├── exchanges/            # Gestión de intercambios, estados, mensajería, reseñas y cierre con QR (checkin/)
    │   ├── login/                # Acceso y registro (Email + Google OAuth)
    │   ├── notifications/        # Server Actions para marcar notificaciones como leídas
    │   ├── privacy/, terms/, cookies/ # Textos legales
    │   ├── profile/              # Perfil, historial, Pasaporte de Competencias, exportar y borrar la cuenta
    │   ├── services/             # Alta, detalle, edición (/edit) y acciones transaccionales
    │   ├── users/[id]/           # Perfil público de miembros de la comunidad
    │   ├── verify/               # Verificación pública de pasaportes por código
    │   ├── workshops/            # Talleres grupales: alta, ficha, reservas y cancelación
    │   └── page.tsx              # Marketplace principal (Ofertas / Busco ayuda / Talleres) con filtros avanzados
    ├── components/               # Navbar, MobileTabBar, PageShell, Footer, SubmitButton, ConfirmButton, ServiceForm, UniversityCombobox, ExchangeTimeline…
    ├── lib/                      # Prisma, notificaciones, calendario, control de admin, transiciones de estado y recordatorios
    └── utils/supabase/           # Clientes SSR, navegador y administración (clave secreta) de Supabase
```

---

## ⚙️ Instalación y Ejecución en Local

1. **Clonar el repositorio y situarse en la rama de desarrollo:**
   ```bash
   git clone https://github.com/javiariasr/banco-tiempo-tfm.git
   cd banco-tiempo-tfm
   git checkout dev
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno:**
   Copia la plantilla con `cp .env.example .env` y rellena las credenciales de Supabase y PostgreSQL:
   ```env
   DATABASE_URL="postgresql://..."
   DIRECT_URL="postgresql://..."
   NEXT_PUBLIC_SUPABASE_URL="https://..."
   NEXT_PUBLIC_SUPABASE_ANON_KEY="..."
   CRON_SECRET="..."   # Secreto del endpoint /api/cron/remind-pending-exchanges
   SUPABASE_SECRET_KEY="sb_secret_..."   # Solo servidor: baja en Supabase Auth al borrar una cuenta
   GEMINI_API_KEY="..."   # Asistente de IA (src/lib/gemini.ts)
   NEXT_PUBLIC_APP_URL="http://localhost:3000"   # Opcional: origen de los QR (si falta, se toma de la petición)
   TELEGRAM_BOT_TOKEN="..."   # Opcional: sin token, Telegram funciona en modo simulado
   NEXT_PUBLIC_TELEGRAM_BOT_USERNAME="..."   # Opcional: nombre del bot, sin @
   ```
   La clave secreta está en Supabase → Project Settings → API Keys → *Secret keys*. No debe exponerse nunca en el cliente.

   El correo de «¿Has olvidado tu contraseña?» no necesita variables: se configura en el panel de Supabase (SMTP y plantilla), como se explica en [`docs/HITO10.md`](./docs/HITO10.md#4-configuración-en-supabase).

4. **Sincronizar esquema de base de datos y generar cliente Prisma:**
   ```bash
   npx prisma generate
   npx prisma db push
   ```

5. **Arrancar el servidor de desarrollo:**
   ```bash
   npm run dev
   ```
   La aplicación estará disponible en `http://localhost:3000`.

   **Probar desde el móvil:** con el móvil en la misma red wifi, abre `http://<IP-del-ordenador>:3000`. `next.config.ts` permite los orígenes `192.168.*.*` (`allowedDevOrigins`); si tu red usa otro rango, añádelo ahí.

   **Bot de Telegram en local** (opcional, en otra terminal): `npm run telegram:poll`. Telegram no entrega los mensajes por consulta mientras haya un webhook registrado: si el bot de producción usa el mismo token, quítalo antes con `npm run telegram:webhook -- delete` y vuelve a registrarlo al terminar.

6. **Comprobación móvil automática** (con la aplicación arrancada):
   ```bash
   npm run check:mobile
   ```

7. **Pruebas automáticas** (necesitan Docker en marcha; no tocan la base de datos de `.env`):
   ```bash
   npm test                 # 280 pruebas, alrededor de un minuto
   npm run test:coverage    # con informe de cobertura en coverage/index.html
   ```

8. **Medición de la interfaz** (sobre el build de producción: `npm run build && npx next start -p 3457`):
   ```bash
   BASE_URL=http://localhost:3457 LABEL=v3 RUNS=5 npm run lighthouse   # Lighthouse, 8 páginas, móvil y escritorio
   W=390 H=844 npm run audit:ux -- docs/ux-audit/v3/movil http://localhost:3457   # 24 vistas
   ```

---

## 🔑 Credenciales de Evaluación

> ⚠️ **Solo para la evaluación académica del TFM.** Se publican en claro de forma intencionada para que el tribunal pueda probar todas las funcionalidades, y se eliminarán o cambiarán al finalizar la evaluación. No deben reutilizarse en ningún entorno real.

| Rol | Email | Contraseña |
| :--- | :--- | :--- |
| Administrador (`ADMIN`) | `admin@gmail.com` | `123456` |

La cuenta de administrador da acceso a la consola de moderación `/admin/disputes`. El rol `ADMIN` no se obtiene desde la interfaz: se asigna en base de datos (ver [`docs/HITO3.md`](./docs/HITO3.md#2-credenciales-de-evaluación)).

---

## 📄 Documentación Adicional

* [Detalle técnico del Hito 2 (`docs/HITO2.md`)](./docs/HITO2.md)
* [Detalle técnico del Hito 3 (`docs/HITO3.md`)](./docs/HITO3.md)
* [Detalle técnico del Hito 4 (`docs/HITO4.md`)](./docs/HITO4.md)
* [Detalle técnico del Hito 5 (`docs/HITO5.md`)](./docs/HITO5.md), con el apartado «Evaluación Heurística y Refinamiento Iterativo de la Interfaz»
* [Detalle técnico del Hito 6 (`docs/HITO6.md`)](./docs/HITO6.md): RGPD, cierre presencial con QR, Pasaporte de Competencias y lo pendiente de correo
* [Detalle técnico del Hito 7 (`docs/HITO7.md`)](./docs/HITO7.md): transferencias, horarios, recomendaciones y avisos por Telegram
* [Detalle técnico del Hito 8 (`docs/HITO8.md`)](./docs/HITO8.md): rediseño visual, piezas comunes y mediciones
* [Detalle técnico del Hito 9 (`docs/HITO9.md`)](./docs/HITO9.md): pruebas automáticas, fallos corregidos y cobertura
* [Detalle técnico del Hito 10 (`docs/HITO10.md`)](./docs/HITO10.md): recuperar la contraseña por correo, configuración de Supabase y Gmail, y mejoras posibles
* [Detalle técnico del Hito 11 (`docs/HITO11.md`)](./docs/HITO11.md): revisión de seguridad, límites de uso, permisos de cada acción y pendiente para el despliegue
* [Detalle técnico del Hito 12 (`docs/HITO12.md`)](./docs/HITO12.md): despliegue en Vercel, variables de producción, tareas programadas, webhook de Telegram y comprobaciones
* [Auditoría UX/UI v1 (`docs/UX_UI_AUDIT.md`)](./docs/UX_UI_AUDIT.md), [v2 (`docs/UX_UI_AUDIT_v2.md`)](./docs/UX_UI_AUDIT_v2.md) y [v3 (`docs/UX_UI_AUDIT_v3.md`)](./docs/UX_UI_AUDIT_v3.md)
