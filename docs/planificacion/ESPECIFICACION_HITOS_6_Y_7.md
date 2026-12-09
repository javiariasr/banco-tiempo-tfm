# Especificación Técnica de Desarrollo — Hito 6 y Hito 7 (ChronoShare)

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario y Local  
**Rama base de trabajo:** `dev` (Prohibido tocar `main` o desplegar a producción)  
**Stack:** Next.js 16 (App Router, Server Components, Server Actions, Route Handlers), React 19, TypeScript, Prisma ORM, PostgreSQL (Supabase), Tailwind CSS, Gemini SDK (`src/lib/gemini.ts`).

## Convenciones Generales para el Agente de Desarrollo

1. **Aislamiento Git:** Desarrollar cada bloque en su propia rama `feat/hito6-...` o `feat/hito7-...` creada desde `dev`. Validar siempre con `npx prisma validate`, `npx prisma generate` y `npm run build` antes de fusionar en `dev`.
2. **Seguridad Zero-Trust:** Toda `Server Action` y `Route Handler` debe autenticar al usuario mediante `supabase.auth.getUser()`, validar entradas en servidor y garantizar atomicidad mediante `prisma.$transaction(...)`.
3. **Principio UI/UX («Complejidad progresiva con interfaz mínima»):** No añadir nuevos enlaces principales al `Navbar`. Integrar las nuevas funciones dentro de los flujos existentes (`/profile`, `/`, `/exchanges/[id]`, `/users/[id]`, `/login`) manteniendo un diseño limpio, mobile-first y totalmente en español.

---

# HITO 6: Confianza Institucional, Acceso Fluido, RGPD y Valor Académico

**Objetivo:** Dotar a ChronoShare de mecanismos verificables de identidad académica, validación presencial de asistencia, certificación oficial de horas colaboradas, cumplimiento normativo RGPD/LOPDGDD y una experiencia de acceso rápida y segura.

## Bloque 6.1 — Verificación Institucional Universitaria por OTP (`feat/hito6-verificacion-campus`)

### 1. Problema y Valor Funcional

Actualmente cualquier usuario puede vincular una universidad del catálogo RUCT en `/profile` sin demostrar pertenencia real. Este bloque permite validar un correo electrónico institucional (ej. `@alumnos.upm.es`, `@ucm.es`, `@ugr.es`, `@us.es`, etc.) mediante un código OTP de 6 dígitos, otorgando el distintivo **«🎓 Campus Verificado»**.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Añadir al modelo `User`:

```prisma
institutionalEmail      String?   @unique
institutionalVerifiedAt DateTime?
```

Crear modelo `EmailVerificationOtp`:

```prisma
model EmailVerificationOtp {
  id        String   @id @default(cuid())
  userId    String
  email     String
  codeHash  String
  attempts  Int      @default(0)
  expiresAt DateTime
  createdAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}
```

*(Añadir la relación inversa `verificationOtps EmailVerificationOtp[]` en `User`).*

### 3. Reglas de Seguridad e Implementación

* **Validación de dominio académico (`src/lib/academic-domains.ts`):**
  * Verificar formato de email válido y comprobar que el dominio pertenece a una institución educativa/universitaria (patrones reconocidos `.edu`, `.edu.es`, subdominios universitarios españoles conocidos como `upm.es`, `ucm.es`, `uam.es`, `uc3m.es`, `urjc.es`, `uah.es`, `ub.edu`, `uab.cat`, `upc.edu`, `upf.edu`, `uv.es`, `upv.es`, `us.es`, `upo.es`, `ugr.es`, `uma.es`, `uca.es`, `uco.es`, `ujaen.es`, `ual.es`, `uhu.es`, `unizar.es`, `uniovi.es`, `unican.es`, `ehu.eus`, `unavarra.es`, `unirioja.es`, `usal.es`, `uva.es`, `unileon.es`, `ubu.es`, `usc.gal`, `uvigo.es`, `udc.es`, `um.es`, `upct.es`, `ua.es`, `umh.es`, `uji.es`, `ull.es`, `ulpgc.es`, `unex.es`, `uclm.es`, `uib.es`, `uned.es`, o dominios institucionales municipales/asociativos configurables).
* **Generación y almacenamiento seguro del OTP:**
  * Código numérico aleatorio criptográfico (`crypto.randomInt(100000, 999999)`), almacenado **hasheado** con SHA-256 (`codeHash`), con caducidad de **15 minutos** (`expiresAt`) y límite máximo de **5 intentos fallidos** (`attempts`).
  * *Rate limiting* básico: impedir solicitar más de 1 código cada 60 segundos por usuario.
* **Envío desacoplado (`src/lib/mailer.ts`):**
  * Si existe `process.env.RESEND_API_KEY`, enviar el email vía API REST de Resend (`fetch('https://api.resend.com/emails', ...)` sin añadir dependencias pesadas).
  * Si **no** existe `RESEND_API_KEY` (entorno local/demo sin SMTP), registrar claramente el código en consola del servidor (`[DEV OTP] Email: ... | Código: 123456`) y devolver `{ ok: true, devHint: true }` para permitir pruebas fluidas en local.
* **UI/UX en `/profile` y Perfil Público (`/users/[id]`):**
  * En `/profile`, añadir una tarjeta compacta **«Verificación académica»** dentro de la sección de afiliación:
    * Estado no verificado: input para correo institucional + botón *«Enviar código»*, seguido de input de 6 dígitos + *«Verificar»*.
    * Estado verificado: badge verde **«🎓 Campus Verificado · usuario@universidad.es»** con opción discreta de desvincular si cambia de correo.
  * Mostrar el distintivo **«🎓 Verificado»** en `/users/[id]`, en las tarjetas de servicio y en el detalle de intercambios.

---

## Bloque 6.2 — Pasaporte de Competencias y Certificado Verificable en PDF (`feat/hito6-certificado-pdf`)

### 1. Problema y Valor Funcional

Los estudiantes necesitan acreditar las horas de mentoría, apoyo académico y voluntariado realizadas en la plataforma (para reconocimiento de créditos ECTS, currículo o becas). Este bloque permite descargar un **Certificado Oficial en PDF** con código QR único y una página pública de verificación criptográfica (`/verify/[code]`).

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Crear modelo `CompetencyCertificate`:

```prisma
model CompetencyCertificate {
  id                  String   @id @default(cuid())
  verificationCode    String   @unique
  userId              String
  snapshotName        String
  snapshotUniversity  String?
  snapshotCenter      String?
  isVerifiedStudent   Boolean  @default(false)
  totalHoursProvided  Float
  totalExchangesCount Int
  totalWorkshopsCount Int
  ratingAvg           Float
  categoryBreakdown   Json
  issuedAt            DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, issuedAt])
}
```

*(Añadir `certificates CompetencyCertificate[]` en `User`).*

### 3. Implementación Técnica

* **Dependencias ligeras:** Instalar `pdf-lib` y `qrcode` (`npm install pdf-lib qrcode @types/qrcode`). No usar Puppeteer ni Chromium para mantener compatibilidad total con entornos serverless.
* **Generación de Snapshot y PDF (`POST /api/certificates/generate` y `GET /api/certificates/[id]/pdf`):**
  * Recalcular en servidor desde la base de datos real (nunca confiar en datos del cliente):
    * Suma de horas de intercambios `COMPLETED` donde `providerId === user.id` (distinguiendo cuántas cuentan con verificación presencial QR).
    * Suma de talleres grupales `COMPLETED` impartidos por el usuario.
    * Desglose por categoría (`Académico`, `Idiomas`, `Tecnología`, `Hogar`, `Otros`), valoración media y número de reseñas.
  * Exigir un mínimo de al menos **1 intercambio o taller completado** (`totalHoursProvided > 0`) para emitir certificado.
  * Generar `verificationCode` único (formato legible tipo `CS-2026-XXXXXXXX`).
  * Construir con `pdf-lib` un documento A4 limpio con cabecera institucional de **ChronoShare**, datos del estudiante, universidad/centro RUCT, sello *Campus Verificado* (si aplica), tabla de horas impartidas por categoría, valoración media y código QR apuntando a `${NEXT_PUBLIC_APP_URL}/verify/${verificationCode}`.
* **Página Pública de Verificación (`src/app/verify/[code]/page.tsx`):**
  * Ruta pública (sin login obligatorio) donde cualquier universidad o tribunal puede introducir o escanear el código y comprobar los datos inmutables del certificado emitido.
* **UI/UX en `/profile`:**
  * Añadir en la tarjeta de reputación/impacto personal un botón **«📄 Descargar Pasaporte de Competencias (PDF)»** y listado de certificados emitidos.

---

## Bloque 6.3 — Acceso Recurrente Seguro, Autocompletado y *Magic Link* (`feat/hito6-recordar-acceso`)

### 1. Problema y Valor Funcional

Facilitar que los estudiantes vuelvan a entrar en la plataforma en segundos sin reescribir credenciales en cada visita, combinando compatibilidad nativa con gestores de contraseñas, recordatorio seguro del último correo y acceso sin contraseña mediante **Magic Link**, cumpliendo estrictamente con las normas de seguridad OWASP/NIST.

### 2. Implementación Técnica y Seguridad

* **Compatibilidad nativa con Gestores de Contraseñas (`src/app/login/LoginForm.tsx`):**
  * Utilizar un `<form>` estándar con `method="post"`, `id`, `name` y atributos semánticos exactos:
    * Input de correo: `type="email"`, `name="email"`, `autoComplete="username"`.
    * Input de contraseña: `type="password"`, `name="password"`, `autoComplete="current-password"` (y `autoComplete="new-password"` en registro).
  * Nunca almacenar contraseñas en `localStorage` ni cookies propias.
* **Recordatorio seguro del último correo utilizado:**
  * Checkbox opcional **«Recordar mi correo en este dispositivo»** (marcado por defecto) que guarda **únicamente** el email en `localStorage` (`chronoshare_last_email`) para pre-rellenar el formulario si se cierra sesión manualmente.
* **Acceso sin contraseña con *Magic Link* (`sendMagicLink` en `src/app/login/actions.ts`):**
  * Añadir en la pestaña de inicio de sesión de `/login` la opción secundaria **«✉️ Entrar con enlace mágico por correo (sin contraseña)»**.
  * Invoca `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } })`, reutilizando el mismo flujo `/auth/callback` ya existente para aprovisionar o autenticar al usuario.

---

## Bloque 6.4 — Cumplimiento Normativo RGPD / LOPDGDD y Derechos del Usuario (`feat/hito6-rgpd-privacidad`)

### 1. Problema y Valor Funcional

Para operar en producción real en España/UE y cumplir con el artículo 13 del RGPD y la LOPDGDD, la plataforma debe informar explícitamente antes de recoger datos personales en el registro, ofrecer textos legales claros y permitir al usuario ejercer sus derechos de **portabilidad (exportación)** y **supresión/anonimización** sin corromper la integridad del libro mayor *Escrow*.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Añadir al modelo `User`:

```prisma
privacyAcceptedAt DateTime?
isAnonymized      Boolean   @default(false)
```

### 3. Implementación Técnica y Legal

* **Páginas Legales Informativas (SSG / estáticas ligeras):**
  * `src/app/privacy/page.tsx` (**Política de Privacidad RGPD**): Responsable del tratamiento, finalidad (gestión del banco de tiempo universitario y local), base jurídica (consentimiento y ejecución del servicio), minimización de datos (Telegram vinculado por token sin teléfono), conservación y derechos ARCO-POL.
  * `src/app/terms/page.tsx` (**Condiciones de Uso**): Naturaleza no lucrativa del intercambio de horas (`1h = 1h`), reglas de custodia *Escrow*, conducta en la comunidad y resolución de disputas.
  * `src/app/cookies/page.tsx` (**Política de Cookies**): Declaración transparente de uso exclusivo de **cookies técnicas estrictamente necesarias** (sesión SSR de Supabase Auth), exentas de banner invasivo conforme a la LSSI-CE y guía de la AEPD.
* **Consentimiento explícito en el Registro (`src/app/login/LoginForm.tsx` y `actions.ts`):**
  * En la pestaña de **Registro** (y en el primer acceso OAuth si `privacyAcceptedAt` es nulo), exigir marcar la casilla (desmarcada por defecto): *«He leído y acepto la Política de Privacidad y las Condiciones de Uso»*. Validar en servidor y registrar `privacyAcceptedAt = new Date()`.
* **Footer Global Discreto (`src/components/Footer.tsx` en `src/app/layout.tsx`):**
  * Pie de página limpio con enlaces a `/privacy`, `/terms`, `/cookies` y `/impact`.
* **Derechos de Portabilidad y Supresión en `/profile`:**
  * **Exportar mis datos (`GET /api/profile/export`):** Descarga un archivo `chronoshare-mis-datos.json` autenticado con el perfil, servicios, intercambios, transacciones y reseñas del usuario.
  * **Eliminar cuenta con anonimización contable (`deleteAndAnonymizeAccount`):** En `prisma.$transaction`, elimina sesiones/notificaciones/tokens pendientes, pausa servicios activos, sustituye `name` por `"Usuario eliminado"`, limpia `email`, `bio`, `institutionalEmail`, `telegramChatId` y marca `isAnonymized = true`, preservando los registros históricos de `Transaction` y `Exchange` para mantener la integridad matemática del libro mayor.

---

## Bloque 6.5 — Check-in / Validación Presencial por QR (`feat/hito6-checkin-qr`)

### 1. Problema y Valor Funcional

En sesiones presenciales dentro del campus o barrio (`IN_PERSON`), una de las partes suele olvidar marcar el intercambio como completado al despedirse, o pueden surgir dudas sobre si la tutoría tuvo lugar realmente. Mediante un **código QR efímero**, el proveedor muestra el QR en su móvil al terminar la sesión y el solicitante lo escanea (o introduce el código corto de respaldo), ejecutando al instante la liberación atómica del *Escrow* y dejando constancia verificada de asistencia presencial.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Añadir al modelo `Exchange`:

```prisma
checkinTokenHash   String?
checkinExpiresAt   DateTime?
inPersonVerifiedAt DateTime?
```

### 3. Implementación Técnica y Seguridad

* **Generación de QR Efímero (`generateExchangeCheckinQr` en `src/app/exchanges/[id]/actions.ts`):**
  * Solo disponible para el **proveedor** (`providerId === user.id`) cuando `Exchange.status === 'ACCEPTED'`.
  * Genera un token aleatorio (`crypto.randomBytes(20).toString('hex')`) con caducidad corta (**15 minutos**) y almacena su hash SHA-256 (`checkinTokenHash`).
  * Renderiza en pantalla un código QR (usando `qrcode` ya instalado en el Bloque 6.2) que apunta a `${APP_URL}/exchanges/${exchange.id}/checkin?token=${rawToken}` junto a un botón de copiar enlace directo para pruebas en escritorio.
* **Validación y Liquidación Atómica (`src/app/exchanges/[id]/checkin/page.tsx` y `confirmInPersonCheckin`):**
  * Verifica que el usuario autenticado es el **solicitante** (`requesterId === user.id`), que `status === 'ACCEPTED'`, que `checkinExpiresAt > now` y que `sha256(token) === checkinTokenHash` (usando `crypto.timingSafeEqual`).
  * Ejecuta dentro de `prisma.$transaction`:
    1. Libera `heldHours` del solicitante y acredita `INCOME` al proveedor y `EXPENSE` al solicitante en `Transaction`.
    2. Actualiza `Exchange` a `status = 'COMPLETED'`, registra `inPersonVerifiedAt = new Date()` y limpia `checkinTokenHash`.
    3. Envía notificación in-app y por Telegram a ambas partes confirmando la liquidación verificada y habilitando la reseña.
* **UI/UX en `/exchanges/[id]`:**
  * Tarjeta discreta **«📍 Validación presencial rápida (QR)»** para el proveedor con botón *«Mostrar QR de cierre»* y distintivo verde **«✓ Asistencia presencial verificada»** una vez completado (que además se refleja en el Pasaporte de Competencias PDF del Bloque 6.2).

---

# HITO 7: Liquidez, Retención, Notificaciones Interactivas y *Smart Matching*

**Objetivo:** Maximizar la actividad recurrente del banco de tiempo eliminando las fricciones principales de un mercado P2P: el bloqueo inicial al publicar («página en blanco»), la lentitud al acordar fecha/hora en el chat, la falta de coincidencia directa `1:1`, la rigidez para agradecer favores puntuales y la gestión en 1 toque desde Telegram.

## Bloque 7.1 — Onboarding con «Servicios en 1 Clic» (`feat/hito7-onboarding-1clic`)

### 1. Problema y Valor Funcional

Muchos estudiantes recién registrados no saben qué servicio ofrecer y abandonan sin publicar nada. Aprovechando la integración existente con Gemini (`src/lib/gemini.ts`) y la afiliación académica del usuario, se ofrecen 3 propuestas personalizadas publicables con un solo clic.

### 2. Implementación Técnica

* **Acción de sugerencias (`src/app/profile/onboarding-actions.ts`):**
  * Función `getSuggestedServicesForUser(userId)` que toma su `CampusCenter`, `University` y `bio`.
  * Genera 3 propuestas estructuradas (`title`, `description`, `category`, `hoursCost: 1.0`, `modality: 'ONLINE'`) usando Gemini con validación estricta del esquema JSON devuelto y un **fallback determinista local** basado en palabras clave de la facultad/centro (para que funcione al instante incluso sin cuota o clave de Gemini).
* **Publicación instantánea en 1 clic (`publishSuggestedService`):**
  * `Server Action` autenticada que crea el `Service` directamente en estado `ACTIVE` y revalida `/` y `/profile`.
* **UI/UX:**
  * Banner colapsable **«✨ Empieza en 10 segundos: ideas según tu perfil»** en `/profile` (especialmente visible cuando el usuario aún tiene `0` servicios activos) con 3 tarjetas compactas y botón **«Publicar en 1 clic»**.

---

## Bloque 7.2 — Propuesta Rápida de Horario en el Chat (*Quick-Slots*) (`feat/hito7-quick-slots`)

### 1. Problema y Valor Funcional

Acordar fecha y hora por mensajes de texto genera abandono. Los *Quick-Slots* permiten proponer hasta 3 franjas horarias directamente dentro del chat del intercambio para que la otra parte acepte una con un solo clic.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Ampliar `Message` para soportar mensajes interactivos de propuesta horaria sin romper los mensajes de texto existentes:

```prisma
enum MessageType {
  TEXT
  SCHEDULE_PROPOSAL
}
```

Añadir al modelo `Message`:

```prisma
type            MessageType @default(TEXT)
proposedSlots   Json?
selectedSlot    DateTime?
proposalStatus  String?     // "PENDING" | "ACCEPTED" | "DECLINED"
```

### 3. Implementación Técnica

* **Server Actions en `src/app/exchanges/[id]/actions.ts`:**
  * `proposeScheduleSlots(exchangeId, slots: string[])`: Valida que el usuario es participante del intercambio (`ACCEPTED` o `PENDING`), que hay entre 1 y 3 fechas ISO válidas en el futuro y crea un mensaje `SCHEDULE_PROPOSAL` con `proposalStatus = "PENDING"`.
  * `acceptScheduleSlot(messageId, chosenSlotIso)`: Ejecuta una `prisma.$transaction` que verifica que acepta el otro participante, marca `proposalStatus = "ACCEPTED"`, actualiza `Exchange.scheduledAt = new Date(chosenSlotIso)` y notifica a la otra parte (incluyendo aviso en Telegram si lo tiene activo).
* **UI/UX en `/exchanges/[id]`:**
  * Junto al input del chat, botón **«📅 Proponer horario»** con selector compacto de hasta 3 fechas/horas (`datetime-local`).
  * Tarjeta interactiva en el hilo del chat con botón **«Aceptar este hueco»** para el destinatario.

---

## Bloque 7.3 — Modo «Ayuda Express / Disponible Hoy» (`feat/hito7-disponible-hoy`)

### 1. Problema y Valor Funcional

Muchas consultas universitarias o vecinales requieren 30 minutos hoy mismo en lugar de planificar a varios días vista.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Añadir al modelo `User`:

```prisma
availableTodayUntil DateTime?
```

### 3. Implementación Técnica

* **Toggle inteligente en servidor (`toggleAvailableToday`):**
  * Al activarlo, establece `availableTodayUntil` al final del día actual (`23:59:59`) o a `+6 horas` (lo que ocurra antes), evitando estados activos indefinidos. Al desactivarlo, lo pone a `null`.
* **UI/UX en `/profile` y Marketplace (`/`):**
  * Interruptor rápido **«⚡ Disponible hoy»** en `/profile` y filtro rápido pill **«⚡ Disponibles hoy»** en `/`.

---

## Bloque 7.4 — Triangulación Circular y *Smart Matching* (`feat/hito7-smart-matching`)

### 1. Problema y Valor Funcional

En un banco de tiempo P2P, muchas veces **A** tiene lo que necesita **B**, **B** tiene lo que necesita **C**, y **C** tiene lo que necesita **A**, pero ninguno coincide 1:1. Detectar estos ciclos de 3 participantes desbloquea intercambios imposibles de forma manual.

### 2. Implementación Técnica

* **Motor de Triangulación (`src/lib/matching.ts`):**
  * Construye un grafo dirigido en memoria a partir de ofertas activas (`Service`) y demandas abiertas (`HelpRequest`), buscando ciclos de longitud 3 (`U → B → C → U`) para el usuario autenticado `U`, priorizando coincidencia de misma `University` / `CampusCenter`.
* **Recomendaciones Personalizadas (`getRecommendedForUser`):**
  * Ranking heurístico ligero que sugiere hasta 4 servicios o solicitudes relevantes según campus RUCT, universidad, categorías buscadas y disponibilidad hoy.
* **UI/UX en Marketplace (`/`):**
  * Secciones colapsables en la parte superior de `/` (solo si hay coincidencias): **«🎯 Recomendado para ti»** y **«🔄 Cadena de intercambio detectada (3 personas)»**.

---

## Bloque 7.5 — Notificaciones Interactivas por Telegram, Horas Quietas y Digest Semanal (`feat/hito7-notificaciones-telegram`)

### 1. Problema, Privacidad (RGPD) y Valor Funcional

Los estudiantes usan Telegram a diario, pero por privacidad anti-spam la API de Bots de Telegram **no permite iniciar chats desde un número de teléfono** y almacenar teléfonos incrementa innecesariamente la superficie de datos personales (principio de minimización RGPD).

La vinculación se realiza en **2 clics mediante Deep Link (`/start <token>`)** sin pedir teléfono, incorporando:
* **Botones interactivos nativos (*Inline Keyboards*)** para aceptar/rechazar solicitudes o elegir franjas horarias de *Quick-Slots* directamente desde Telegram sin abrir el navegador.
* **Franja configurable de «Horas quietas» (máximo 12 horas seguidas)** para respetar el descanso del estudiante.
* **Resumen semanal inteligente** de oportunidades en su facultad/campus.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Añadir al modelo `User`:

```prisma
telegramChatId          String?   @unique
telegramLinkToken       String?   @unique
telegramLinkExpires     DateTime?
telegramNotifyEvents    Boolean   @default(true)
telegramWeeklyDigest    Boolean   @default(true)
telegramQuietStartHour  Int?      // 0..23 (ej. 22)
telegramQuietEndHour    Int?      // 0..23 (ej. 8)
```

### 3. Implementación Técnica y Seguridad

* **Generación de enlace de vinculación (`generateTelegramLinkToken` en `src/app/profile/telegram-actions.ts`):**
  * Genera token aleatorio (`crypto.randomBytes(24).toString('hex')`) con caducidad de 30 minutos y devuelve `https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}?start=${token}`.
* **Acciones Rápidas con Botones Interactivos (*Inline Keyboards*) (`src/lib/telegram.ts` y `POST /api/telegram/webhook`):**
  * Al enviar notificaciones accionables a Telegram (si no está en horas quietas), adjuntar `reply_markup: { inline_keyboard: [...] }`:
    * **Nueva solicitud de intercambio (`EXCHANGE_REQUESTED`):** Botones `[✅ Aceptar]` (`callback_data: "ex_accept:<exchangeId>"`) y `[❌ Rechazar]` (`callback_data: "ex_reject:<exchangeId>"`).
    * **Propuesta de horarios (`SCHEDULE_PROPOSAL`):** Un botón por cada franja propuesta (`callback_data: "slot_pick:<messageId>:<slotIndex>"`, ej. `📅 Mar 10 · 17:00`).
    * **Resto de notificaciones:** Botón URL directo `[Abrir en ChronoShare]`.
  * **Seguridad del `callback_query` en el Webhook:**
    * Verificar cabecera `X-Telegram-Bot-Api-Secret-Token` contra `process.env.TELEGRAM_WEBHOOK_SECRET`.
    * Identificar al usuario **exclusivamente** buscando `User` por `callback_query.from.id` (`telegramChatId`).
    * Reutilizar exactamente la misma lógica transaccional `prisma.$transaction` de autorización y estado (`PENDING → ACCEPTED/CANCELLED` o aceptación de *Quick-Slot*) con idempotencia frente a pulsaciones repetidas.
    * Responder a Telegram con `answerCallbackQuery` y editar el mensaje original (`editMessageText`) mostrando el resultado confirmado (ej. `✅ Solicitud aceptada desde Telegram`) para eliminar los botones ya usados.
* **Validación de «Horas quietas» (Máximo 12 horas seguidas):**
  * Helper `calculateQuietDurationHours(startHour: number, endHour: number): number`:
    * Si `startHour === endHour` → duración `0` (inválido).
    * Si `startHour < endHour` → `endHour - startHour` (ej. `01:00` a `09:00` = `8h`).
    * Si `startHour > endHour` (cruza medianoche) → `(24 - startHour) + endHour` (ej. `22:00` a `08:00` = `10h`).
  * **Regla estricta en cliente y en la `Server Action` (`updateTelegramPreferences`):** Exigir `1 <= duration <= 12`. Si el rango supera las **12 horas seguidas** (ej. `20:00` a `10:00` = `14h`), rechazar con mensaje claro: *«El margen de horas quietas no puede superar las 12 horas seguidas»*.
  * Helper `isWithinQuietHours(now: Date, startHour?: number | null, endHour?: number | null)`: Cuando el usuario está dentro de su franja de descanso, los avisos de Telegram no se envían en tiempo real (permaneciendo visibles en la campana in-app `NotificationBell`).
* **Resumen Semanal Inteligente (`POST /api/cron/telegram-weekly-digest`):**
  * Endpoint protegido por `Authorization: Bearer ${CRON_SECRET}` pensado para ejecutarse los lunes por la mañana.
  * Para cada usuario con `telegramChatId` y `telegramWeeklyDigest === true`, consulta hasta 3 `HelpRequest` abiertas o `Service` recientes en su misma `University` / `CampusCenter` y le envía un mensaje resumen personalizado con enlace directo al Marketplace.
* **UI/UX en `/profile`:**
  * Tarjeta **«📲 Avisos interactivos en Telegram»**:
    * Sin vincular: botón **«Conectar con Telegram (sin dar tu teléfono)»**.
    * Vinculado: badge verde **«Telegram conectado»**, interruptores para *Avisos y acciones rápidas* y *Resumen semanal del campus*, selector opcional **«🌙 Horas quietas (no molestar)»** con dos desplegables (`Desde` y `Hasta`) indicando en vivo la duración seleccionada (validando `≤ 12h`), y botón **«Desvincular»**.

---

## Bloque 7.6 — Transferencia / Donación Directa de Horas entre Compañeros (`feat/hito7-transferencia-p2p`)

### 1. Problema y Valor Funcional

Un estudiante nuevo puede necesitar urgentemente un servicio de `3.0h` teniendo solo `2.0h` disponibles, o un usuario con saldo acumulado puede querer agradecer un favor espontáneo dentro del campus que no pasó por un anuncio previo. Las **transferencias P2P directas** aportan liquidez social inmediata manteniendo trazabilidad completa en el libro mayor.

### 2. Cambios en Base de Datos (`prisma/schema.prisma`)

Ampliar el enumerado `TransactionType`:

```prisma
enum TransactionType {
  WELCOME_BONUS
  ESCROW_HOLD
  ESCROW_RELEASE
  INCOME
  EXPENSE
  COMMUNITY_RESERVE
  PEER_TRANSFER_OUT
  PEER_TRANSFER_IN
}
```

### 3. Implementación Técnica y Seguridad Anti-Abuso

* **Server Action transaccional (`transferHoursToPeer` en `src/app/users/[id]/actions.ts`):**
  * Valida sesión activa (`sender.id !== recipient.id`), que ambos usuarios existan y no estén anonimizados (`!isAnonymized`).
  * Valida cantidad permitida: entre **`0.5h` y `3.0h`** en tramos de `0.5h`, más un concepto obligatorio (5–140 caracteres).
  * **Control anti-abuso y conservación de saldo:**
    * Exige que el emisor haya completado al menos **1 intercambio o taller** en la plataforma (evita creación de cuentas múltiples para drenar bonos de bienvenida).
    * Límite máximo de **3.0h enviadas cada 24 horas** por usuario (consultando `Transaction` con `type: 'PEER_TRANSFER_OUT'` en las últimas 24h).
  * Ejecuta en `prisma.$transaction`:
    1. Verifica que `sender.availableHours >= amount`.
    2. Decrementa `sender.availableHours` en `amount` e incrementa `recipient.availableHours` en `amount`.
    3. Registra dos asientos contables espejo en `Transaction`: `PEER_TRANSFER_OUT` (`-amount`) para el emisor y `PEER_TRANSFER_IN` (`+amount`) para el receptor con el motivo indicado.
    4. Dispara notificación in-app y por Telegram al receptor.
* **UI/UX en `/users/[id]` y `/profile`:**
  * En `/users/[id]`, botón discreto **«🎁 Transferir horas»** junto a la cabecera del perfil que abre un modal compacto con selector de importe (`0.5h` a `3.0h`) y motivo.
  * En `TransactionHistory.tsx` (`/profile`), mostrar distintivos claros para horas enviadas y recibidas entre compañeros.

---

## Checklist de Verificación Final antes de Cerrar Hitos 6 y 7

1. `npx prisma db push && npx prisma generate` sin errores.
2. `npm run build` limpio (TypeScript estricto + Next.js App Router).
3. Verificación funcional completa en local (`dev`):
   * OTP institucional en `/profile` + sello *Campus Verificado*.
   * Check-in presencial por QR en `/exchanges/[id]` con liberación automática de *Escrow*.
   * Descarga de Pasaporte de Competencias en PDF con QR + verificación pública `/verify/[code]`.
   * Autocompletado de credenciales, recordatorio de email y *Magic Link* en `/login`.
   * Casilla obligatoria de privacidad en registro, páginas `/privacy`, `/terms`, `/cookies`, exportación JSON y baja con anonimización en `/profile`.
   * Onboarding en 1 clic, *Quick-Slots* en chat, filtro *Disponible hoy*, triangulación *Smart Matching* y transferencias P2P entre compañeros.
   * Vinculación de Telegram sin teléfono, botones interactivos en mensajes, validación de horas quietas `≤ 12h` y digest semanal.
4. Documentación generada en `docs/HITO6.md` y `docs/HITO7.md` y actualizada en `README.md`, manteniendo todo el trabajo exclusivamente en `dev`.