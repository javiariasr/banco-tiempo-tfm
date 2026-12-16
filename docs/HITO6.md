# Documentación Técnica — Hito 6: Privacidad, Confianza y Credenciales

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Ramas de trabajo:** `feat/hito6-rgpd-privacidad` → `feat/hito6-checkin-qr` → `feat/hito6-certificado-pdf` → `feat/hito6-recordar-acceso` (encadenadas)  
**Etiqueta de versión:** `v0.6.0-hito6` (al integrar en `dev`)  
**Estado:** ✅ Completado: bloques 6.4, 6.5 y 6.2, y la parte sin correo del 6.3. ⏸️ Aplazado: todo lo que necesita enviar correos (6.1 y el resto del 6.3).

---

## 1. Resumen Ejecutivo

El Hito 6 parte de la especificación [`docs/planificacion/ESPECIFICACION_HITOS_6_Y_7.md`](./planificacion/ESPECIFICACION_HITOS_6_Y_7.md). Su objetivo es que ChronoShare cumpla tres cosas:

- que trate los datos personales conforme al RGPD;
- que pueda demostrar que un intercambio presencial ocurrió de verdad;
- que el estudiante pueda llevarse un justificante verificable de lo que ha aportado.

| Bloque | Contenido | Estado |
| :--- | :--- | :--- |
| **6.4** | RGPD: textos legales, consentimiento, exportar mis datos y borrar la cuenta | ✅ |
| **6.5** | Cierre presencial con QR y código de respaldo de 6 cifras | ✅ |
| **6.2** | Pasaporte de Competencias en PDF con código de verificación pública | ✅ |
| **6.3** | «Recordar mi correo» y acceso compatible con gestores de contraseñas | ✅ (parte sin correo) |
| **6.3** | Enlace mágico y «¿Has olvidado tu contraseña?» | ⏸️ Necesita correo |
| **6.1** | Verificación del correo universitario con código (OTP) | ⏸️ Necesita correo |

El envío de correos (SMTP o un servicio como Resend) **se aplaza por decisión del proyecto**, y con él los bloques que dependen de él (apartado 8). El orden de trabajo fue 6.4 → 6.5 → 6.2 → 6.3, de forma que nada de lo hecho dependiera de lo aplazado.

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Borrado de la cuenta | **No afecta al libro mayor.** Los asientos y los intercambios se conservan; los datos personales se anonimizan. |
| Acceso tras el borrado | La persona no puede volver a entrar. Se elimina de Supabase Auth y la cuenta anonimizada bloquea cualquier intento de acceso. |
| Datos que se conservan | Ninguno personal. Sí se conserva el **texto de las reseñas** que escribió, sin su nombre, porque forma parte de la reputación de otros. |
| Usuarios existentes | Son de prueba: se marca su aceptación de la privacidad directamente en la base de datos (`prisma/backfill-privacy-consent.ts`, 26 cuentas). Las cuentas nuevas aceptan al registrarse. |
| Responsable del tratamiento | Texto genérico hasta la puesta en producción. |
| «Recordar mi correo» | Desmarcada por defecto: decide el usuario. |
| Integración | Los bloques no se fusionan en `dev` uno a uno, sino al cerrar el hito. |

---

## 3. Bloques de trabajo

### 3.1. Bloque 6.4 — RGPD y control de los propios datos

**Textos legales.** Hay tres páginas públicas que comparten el componente `LegalPage`:

- `/privacy`: Política de Privacidad;
- `/terms`: Condiciones de Uso;
- `/cookies`: Política de Cookies, que solo declara cookies técnicas: la sesión de Supabase y la preferencia `chronoshare_last_email`. Por eso no hace falta un banner.

Las tres se enlazan desde el pie de página.

**Consentimiento.**

- Registro con correo: la casilla `PrivacyConsent` es obligatoria y se comprueba en el servidor. La fecha queda en `User.privacyAcceptedAt`.
- Primer acceso con Google: el usuario ya no se crea automáticamente. La persona pasa por `/bienvenida`, donde acepta (se crea su cuenta con el bono de 5 h) o rechaza (se elimina su usuario de Supabase Auth). El `Navbar` redirige a `/bienvenida` a quien tiene sesión pero todavía no tiene cuenta, salvo en los textos legales y en `/verify`: los textos se abren desde la propia bienvenida para leerlos antes de aceptar. En esas páginas la barra ofrece «Terminar registro».

**Exportar mis datos.** `GET /api/profile/export` descarga un JSON (`buildAccountExport`) con:

- el perfil;
- los servicios;
- las peticiones de ayuda;
- los intercambios, con sus mensajes;
- las reseñas;
- los movimientos del libro mayor;
- las notificaciones;
- los certificados.

**Borrar la cuenta** (`/profile`, sección «Privacidad y datos»):

1. **Bloqueos previos** (`getDeletionBlockers`): no se puede borrar una cuenta que sea de administración ni con intercambios activos o talleres próximos. La interfaz explica qué falta resolver.
2. **Confirmación** escribiendo `BORRAR`.
3. **Anonimización** (`anonymizeAccount`), en una única transacción:
   - el nombre pasa a «Usuario eliminado» y el correo a `eliminado-<id>@anon.invalid`; se vacían la biografía, la universidad y el centro;
   - los mensajes pasan a «[eliminado por borrado de cuenta]»;
   - se vacían las notas de los intercambios, los mensajes de las ofertas, los detalles de las denuncias y los motivos de las disputas;
   - los servicios quedan en pausa y las peticiones de ayuda, cerradas, con la descripción sustituida;
   - se borran las notificaciones y los certificados propios, y se sustituye su nombre en las notificaciones de los demás;
   - **no se toca ningún asiento contable**: la masa de horas y la auditoría siguen cuadrando.
4. **Cierre de la sesión y baja en Supabase Auth** con la clave de administración (`createAdminClient`).

El perfil público de una cuenta anonimizada muestra «Usuario eliminado», sin datos. El panel de impacto deja de contarla como miembro.

| Privacidad en el perfil | Confirmación del borrado | Aviso tras el borrado |
| :---: | :---: | :---: |
| ![Sección de privacidad](./img/hito6/movil-privacidad.png) | ![Confirmación](./img/hito6/movil-borrar-confirmacion.png) | ![Cuenta borrada](./img/hito6/movil-cuenta-borrada.png) |

### 3.2. Bloque 6.5 — Cierre presencial con QR

El cierre presencial solo está disponible en los intercambios **aceptados, presenciales y que no sean talleres** (`isCheckinEligible`). Funciona así:

1. Quien presta el servicio pulsa «Generar código QR». Se crean dos secretos válidos durante **15 minutos**:
   - un token largo, que va dentro del QR y apunta a `/exchanges/[id]/checkin?t=…`;
   - un código de respaldo de **6 cifras**, para cuando no se puede escanear.
2. Quien recibe el servicio escanea el QR con la cámara o escribe el código en su vista del intercambio.
3. Si todo es correcto, el intercambio se cierra **en la misma transacción** que paga las horas (`settleExchange`, compartido con el cierre normal) y queda marcado como **«Confirmado en persona»** (`inPersonVerifiedAt`).

**Seguridad del cierre:**

- En la base de datos solo se guarda el **hash SHA-256** de cada secreto, y se compara en tiempo constante (`timingSafeEqual`).
- Se admiten **5 intentos** fallidos; después hay que generar un código nuevo.
- Solo puede confirmar quien recibe el servicio, y solo una vez: la transición de estado es condicionada (*compare-and-set*), igual que en el resto de operaciones con horas.
- El QR se genera en el servidor como SVG (`qrcode`). En el móvil, la página se desplaza hasta él para que quede a la vista.

| QR para quien presta | Confirmar con el código | Confirmado en persona |
| :---: | :---: | :---: |
| ![QR](./img/hito6/movil-qr-proveedor.png) | ![Confirmar](./img/hito6/movil-qr-confirmar.png) | ![Confirmado](./img/hito6/movil-confirmado-en-persona.png) |

### 3.3. Bloque 6.2 — Pasaporte de Competencias verificable

Desde su perfil, el estudiante emite un **Pasaporte de Competencias**: un resumen de las horas que ha **prestado** en intercambios completados, por categoría, con su valoración media y cuántos intercambios se confirmaron en persona.

- **Instantánea** (`CompetencyCertificate`): los datos se calculan a partir del libro mayor (`computeCertificateSnapshot`, asientos `INCOME` de intercambios completados donde el usuario es el proveedor) y quedan fijados en el momento de la emisión. Si nada ha cambiado desde el último pasaporte, no se crea uno nuevo, sino que se ofrece el existente (`sameSnapshot` compara campo a campo, porque JSONB reordena las claves).
- **PDF** (`pdf-lib`, `GET /api/certificates/[id]/pdf`): solo lo descarga su titular. Incluye el código de verificación `CS-AAAA-XXXXXXXX` y un QR que apunta a la página pública de verificación.
- **Verificación pública** (`/verify` y `/verify/[code]`): cualquiera, por ejemplo una empresa, puede comprobar que el pasaporte existe y ver sus datos sin iniciar sesión. Las páginas llevan `noindex` y la Política de Privacidad explica este tratamiento.

| Pasaporte en el perfil | PDF generado | Verificación pública |
| :---: | :---: | :---: |
| ![Pasaporte](./img/hito6/movil-pasaporte.png) | ![PDF](./img/hito6/cert-1.png) | ![Verificación](./img/hito6/movil-verify-ok.png) |

### 3.4. Bloque 6.3 — Acceso más cómodo (parte sin correo)

- **«Recordar mi correo»**: es una casilla desmarcada por defecto. Si se marca, el correo se guarda solo en el navegador (`localStorage`, clave `chronoshare_last_email`) y se rellena en el siguiente acceso. Si se entra con la casilla desmarcada, se olvida; también tras borrar la cuenta. La contraseña no se guarda nunca.
- **Gestores de contraseñas**: se usan los atributos `autoComplete="username"` y `current-password` / `new-password`, para que el navegador y los gestores ofrezcan guardar y rellenar las credenciales.
- **Vuelta a la página de origen**: el parámetro `next` sobrevive a un error de acceso y se valida (`safeNextPath`) para impedir redirecciones a otros dominios.

![Acceso con el correo recordado](./img/hito6/movil-login-recordado.png)

---

## 4. Modelo de datos

Todos los cambios son **aditivos** y se aplicaron con `prisma db push`, revisando antes el SQL con `prisma migrate diff`.

| Tabla | Campos nuevos |
| :--- | :--- |
| `User` | `privacyAcceptedAt DateTime?`, `isAnonymized Boolean @default(false)` |
| `Exchange` | `checkinTokenHash`, `checkinCodeHash`, `checkinExpiresAt`, `checkinAttempts Int @default(0)`, `inPersonVerifiedAt` |
| `CompetencyCertificate` (nueva) | `verificationCode` (único), instantánea de horas, intercambios, valoración, `inPersonVerifiedCount`, `ratingCount` y `categoryBreakdown Json` |

La tabla nueva tiene **Row Level Security** activado (`prisma/sql/enable-rls.sql`).

---

## 5. Configuración

| Variable | Uso |
| :--- | :--- |
| `SUPABASE_SECRET_KEY` | Clave secreta (`sb_secret_…`) para dar de baja usuarios de Supabase Auth al borrar la cuenta o rechazar la bienvenida. Se acepta también el nombre antiguo, `SUPABASE_SERVICE_ROLE_KEY`. **Solo en `.env`, nunca en el cliente.** |
| `NEXT_PUBLIC_APP_URL` | Opcional. Es el origen público que va en los QR del cierre presencial y del pasaporte. Si falta, se toma de la petición. |

---

## 6. Scripts de datos

Todos son **solo aditivos** y ninguno borra datos. Los dos primeros son idempotentes; los de demostración crean datos nuevos en cada ejecución porque la demo los consume.

| Script | Qué hace |
| :--- | :--- |
| `npx tsx prisma/backfill-privacy-consent.ts` | Marca la aceptación de la privacidad en las cuentas anteriores al hito (`DRY_RUN=1` solo cuenta). |
| `npx tsx prisma/fix-ledger-seed-inicial.ts` | Añade el asiento de reserva (`ESCROW_HOLD`, 1 h) que faltaba en el intercambio de Ana García del script inicial. Su saldo ya era correcto, pero la auditoría lo marcaba como discrepancia. Tras la corrección, **0 discrepancias**. |
| `npm run seed:demo-borrado` | Crea una cuenta desechable con actividad (servicio, intercambio completado, mensaje y reseña) para probar «Borrar mi cuenta» sin destruir la de evaluación. |
| `npm run seed:demo-checkin` | Crea una cuenta nueva con un intercambio presencial aceptado con la cuenta de evaluación, para probar el QR, y la primera vez uno ya «Confirmado en persona». |
| `npm run seed:demo-certificado` | Emite un pasaporte de la cuenta de evaluación (código `CS-2026-GECCXECU`). |

---

## 7. Validación técnica

- **Pruebas de extremo a extremo** en Chrome headless sobre el build de producción:
  - registro con consentimiento;
  - exportación;
  - bloqueos y borrado completo, con la baja en Auth comprobada;
  - QR por enlace y por código;
  - código erróneo, caducidad y límite de intentos;
  - emisión, PDF y verificación del pasaporte;
  - correo recordado.
- **Libro mayor**: `auditLedger()` reconstruye cada saldo desde sus asientos y da **0 discrepancias**, también después de borrar cuentas y cerrar intercambios con QR.
- **Móvil** (`npm run check:mobile`, con `/privacy`, `/terms`, `/cookies` y `/verify` añadidas): 108 comprobaciones sin errores. Los avisos de zona táctil pequeña son los ya conocidos (V2-01).
- **Accesibilidad** de las vistas nuevas: 0 fallos. Durante el hito se corrigió el contraste del verde de los botones principales (emerald-600 → emerald-700).
- `npm run lint` y `npm run build` limpios.

**Pendiente de probar a mano:** el primer acceso con Google (`/bienvenida`), que no se puede automatizar sin una cuenta real de Google.

---

## 8. Pendiente: lo que necesita correo

Cuando se configure el envío de correos (SMTP propio o un servicio como Resend, conectado a Supabase Auth), quedarán por hacer:

1. **6.1 — Verificación del correo universitario**: código de un solo uso (OTP) enviado al correo de la universidad, para marcar la cuenta como verificada.
2. **6.3 — Enlace mágico**: acceder sin contraseña con un enlace enviado por correo.
3. **«¿Has olvidado tu contraseña?»**: recuperación con enlace de restablecimiento. *Hecho en el Hito 10 ([`HITO10.md`](./HITO10.md)); los puntos 1 y 2 siguen como mejoras posibles.*

Ninguno de los bloques cerrados depende de ellos.
