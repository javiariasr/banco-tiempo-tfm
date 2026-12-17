# Documentación Técnica — Hito 11: Revisión de Seguridad

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de trabajo:** `feat/hito11-seguridad`  
**Etiqueta de versión:** `v0.11.0-hito11` (en `dev`)  
**Estado:** ✅ Completado.

---

## 1. Resumen Ejecutivo

El Hito 11 revisa la seguridad de ChronoShare antes del despliegue. Se han comprobado la base de datos, las cabeceras HTTP, los textos que se reciben, el uso de Gemini, los límites de uso, las dependencias y los permisos de cada acción. También se ha cerrado el caso pendiente del Hito 9 sobre las disputas de los talleres.

| Bloque | Contenido | Pruebas | Estado |
| :--- | :--- | :---: | :---: |
| **11.1** | La campana recibe los avisos en tiempo real (permiso de lectura con RLS) | — | ✅ |
| **11.2** | Cabeceras de seguridad en todas las respuestas | 6 | ✅ |
| **11.3** | Longitud máxima de los textos libres, también en el servidor | 6 | ✅ |
| **11.4** | Tiempos máximos para Gemini y resumen de opiniones solo con sesión | 7 | ✅ |
| **11.5** | Límites de uso por persona | 10 | ✅ |
| **11.6** | Disputa de una plaza de taller con reparto al Fondo Comunitario | 5 | ✅ |
| **11.7** | Dependencias al día y `npm audit` sin avisos | — | ✅ |
| **11.8** | Revisión de permisos de las 49 acciones y 10 rutas, y de los secretos | — | ✅ |
| | **Total nuevas** (274 en total) | **34** | |

Se han encontrado y corregido **tres fallos**: la campana no recibía avisos en tiempo real, el resumen de opiniones con IA se podía pedir sin sesión, y la disputa de una plaza de taller pagaba al ponente sin el reparto con el Fondo.

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Cambios en Supabase | Solo aditivos y sin tocar datos: un permiso de lectura y una tabla nueva. Antes de cada uno se comprobó el SQL exacto que se iba a ejecutar. |
| Política de contenidos (CSP) | Sin restringir scripts ni estilos: Next.js los inserta en línea y exigir *nonces* obligaría a renderizar cada página por petición. Se cubre lo que sí aplica: marcos, base de enlaces, plugins y destino de formularios. |
| Límites de uso | En la base de datos, no en memoria: en un despliegue con varias instancias, la memoria de cada una no ve las peticiones de las demás. |
| Prisma 7 | No se migra. Los avisos estaban en la herramienta de línea de comandos y se corrigen forzando la versión arreglada solo dentro de ella. |
| Next.js 16.5 | No se actualiza: 16.4.6 es la última de su serie, no tiene avisos y 16.5 trae cambios de comportamiento. |
| HTTPS y dominio | Quedan para el Hito 12 (despliegue). La cabecera HSTS ya se envía en producción. |

---

## 3. Base de Datos y Tiempo Real (11.1)

Las 16 tablas tienen Row Level Security y la clave pública de Supabase no puede leerlas (`401` en la API REST). Prisma se conecta como `postgres`, que no está sujeto a RLS.

**Fallo encontrado:** la tabla `Notification` tenía su política («cada persona ve solo sus avisos»), pero el rol `authenticated` no tenía permiso de lectura. Supabase Realtime comprueba ese permiso antes de entregar cada aviso, así que los descartaba en silencio: la campana solo se actualizaba al abrirla o al recargar.

**Arreglo:** `prisma/sql/enable-rls.sql` concede ahora solo lectura de `Notification` a `authenticated` y crea la política si falta. Antes de aplicarlo se probó dentro de una transacción deshecha al final: con una sesión simulada se ven 21 de 73 avisos (los propios) y ninguno ajeno, y el resto de tablas siguen cerradas.

La tabla nueva del bloque 11.5 (`RateLimitEvent`) también tiene RLS, sin ningún permiso para la API pública.

---

## 4. Cabeceras de Seguridad (11.2)

Definidas en `next.config.ts` (`SECURITY_HEADERS`) para todas las rutas:

| Cabecera | Valor | Para qué |
| :--- | :--- | :--- |
| `Content-Security-Policy` | `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'` | Que nadie muestre la web en un marco (*clickjacking*), cambie la base de los enlaces o envíe los formularios a otro sitio |
| `X-Frame-Options` | `DENY` | Lo mismo para navegadores antiguos |
| `X-Content-Type-Options` | `nosniff` | Que el navegador no adivine tipos de archivo |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | No enviar rutas completas a otros sitios |
| `Permissions-Policy` | sin cámara, micrófono, ubicación, pagos ni USB | La web no los usa: el QR del cierre presencial se lee con la cámara del propio móvil |
| `Cross-Origin-Opener-Policy` | `same-origin` | Aislar la ventana de otras webs |
| `Strict-Transport-Security` | un año, solo en producción | Obligar a HTTPS una vez desplegada |

Además se deja de enviar `X-Powered-By`. Comprobado con la aplicación arrancada y con `check:mobile` (27 páginas, con y sin sesión).

---

## 5. Textos, Gemini y Límites de Uso (11.3 a 11.5)

### 5.1. Longitudes máximas

`src/lib/text-limits.ts` reúne los límites que faltaban. Los formularios los aplican con `maxLength` y el servidor los vuelve a comprobar, porque una petición hecha a mano puede saltarse el formulario.

| Texto | Máximo |
| :--- | :---: |
| Mensaje del chat | 2000 |
| Comentario de una valoración | 1000 |
| Nombre (también el que llega de Google, que se recorta) | 80 |
| Presentación del perfil | 500 |
| Universidad o zona escrita a mano | 120 |
| Idea para el asistente de IA | 300 |

Los textos ya guardados en Supabase están todos por debajo.

### 5.2. Gemini

- **Tiempos máximos:** 10 s por modelo y 20 s en total, contando los de reserva (`GEMINI_TIMEOUTS`). Antes el resumen de opiniones y el asistente de servicios podían esperar sin límite.
- **Fallo encontrado:** el resumen de opiniones con IA no comprobaba la sesión, así que cualquier visitante o un script podía lanzar peticiones de pago. Ahora exige una cuenta activa y el botón solo aparece con sesión.
- **Menos texto y menos riesgo:** cada reseña se recorta a 300 caracteres antes de enviarla, y el prompt indica que los textos de usuario son datos, no instrucciones.

### 5.3. Límites de uso

`src/lib/rate-limit.ts` anota cada uso en la tabla `RateLimitEvent` y bloquea por persona y acción, para que dos peticiones simultáneas no se cuelen con el último hueco. Los usos antiguos se borran al registrar otro, y todos al borrar la cuenta.

| Acción | Límite | Al llegar al límite |
| :--- | :--- | :--- |
| IA (asistente, resumen e ideas) | 20 por hora | Mensaje; las ideas del perfil pasan a las de reserva, sin error |
| Mensajes del chat | 20 por minuto | Mensaje en el intercambio |
| Denuncias | 10 por hora | Mensaje en la ficha |
| Publicar (servicios, tablón, talleres e ideas) | 10 por hora en total | Mensaje en el formulario |

El acceso, el alta y la recuperación de la contraseña ya tienen los límites de Supabase Auth.

---

## 6. Disputa de una Plaza de Taller (11.6)

Pendiente desde el Hito 9. En un taller, cada plaza paga la duración *D* y el ponente cobra `min(D, 2,5·D/N)`; el resto va al Fondo Comunitario. Si moderación resolvía una disputa a favor del ponente, este cobraba la plaza entera; con el reparto 50/50, la mitad de la plaza.

| 10 plazas de 1 h | Antes | Ahora |
| :--- | :--- | :--- |
| A favor del ponente | 1 h al ponente | 0,25 h al ponente y 0,75 h al Fondo |
| Reparto 50/50 | 0,5 h al ponente | 0,12 h al ponente, 0,38 h al Fondo y 0,5 h de vuelta |
| Reembolso | todo de vuelta | sin cambios |

`computeWorkshopDisputeShares` aplica a lo cobrado la misma proporción que al confirmar la asistencia, redondeando hacia abajo la parte del ponente. El aviso de la resolución indica el reparto. Una prueba recorre todas las combinaciones permitidas (0,5 a 4 h y 1 a 30 plazas): no se pierde ninguna centésima y el ponente nunca cobra más que sin disputa.

---

## 7. Dependencias (11.7)

`npm audit` pasa de 6 avisos (1 crítico, 4 altos y 1 bajo) a **0**.

| Paquete | Origen | Solución |
| :--- | :--- | :--- |
| `cross-spawn` (crítico), `minimatch` (bajo) | ESLint, solo en desarrollo | `npm audit fix` |
| `effect`, `deepmerge-ts` y los 2 avisos que arrastraban `prisma` y `@prisma/config` | Herramienta de línea de comandos de Prisma | `overrides` solo dentro de `@prisma/config`: `effect` 3.22.6 y `deepmerge-ts` 8.0.2 |

Además: React 19.3.1, Tailwind 4.3.5, y actualizaciones dentro de los rangos de `@google/genai`, `@supabase/supabase-js` y `lucide-react`. Se comprobó que `prisma validate`, `generate` y `db push` (el que crea la base de pruebas) siguen funcionando.

---

## 8. Revisión de Permisos (11.8)

Se han revisado las **49 acciones de servidor** y las **10 rutas**. Todas comprueban la sesión con `supabase.auth.getUser()` (que valida el token con Supabase, no solo la cookie) salvo las públicas a propósito.

### 8.1. Acciones de servidor

| Grupo | Acciones | Quién puede | Qué se comprueba |
| :--- | :--- | :--- | :--- |
| Acceso | `login`, `signup`, `signout`, `requestPasswordReset`, `updatePassword`, `acceptWelcome`, `declineWelcome` | Cualquiera; la contraseña nueva y la bienvenida, con sesión | Consentimiento de privacidad, cuenta no anonimizada, `next` solo a rutas internas |
| Intercambios | `requestExchange`, `acceptExchange`, `cancelExchange`, `completeExchange`, `scheduleExchange` | Las dos partes, cada una lo suyo | Aceptar solo quien presta; pagar solo quien pide; cambios de estado condicionados |
| Chat y horarios | `sendMessage`, `proposeSchedule`, `acceptProposalSlot`, `declineProposal` | Las dos partes | Participar en el intercambio; no responder a la propia propuesta; límite de mensajes |
| Valoraciones y disputas | `submitReview`, `openDispute` | Las dos partes | Una valoración por persona, solo completado; una disputa por intercambio |
| Cierre presencial | `generateCheckin`, `confirmCheckinByCode`, `confirmCheckinByToken` | Mostrar el código, quien presta; confirmar, quien pide | Código y enlace caducan y son de un solo uso |
| Servicios | `createService`, `updateService`, `toggleServiceStatus`, `generateServiceWithAI` | Con sesión; editar, solo el autor | Autor; límites de publicar y de IA |
| Tablón | `createHelpRequest`, `offerHelp`, `withdrawOffer`, `acceptOffer`, `closeHelpRequest` | Con sesión | No ofrecerse a lo propio; retirar solo la oferta propia; aceptar y cerrar solo el autor |
| Talleres | `createWorkshop`, `bookWorkshop`, `cancelWorkshop` | Con sesión | No reservar el propio; cancelar solo el ponente; sin sobreventa |
| Perfil y cuenta | `updateProfile`, `setAvailableToday`, `issueCertificate`, `deleteMyAccount`, `loadServiceSuggestions`, `publishSuggestedService`, Telegram (3) | Solo sobre la propia cuenta | El id sale de la sesión, nunca del formulario |
| Horas entre personas | `transferHoursToPeer` | Con sesión | No a uno mismo; importe y motivo válidos; bloqueo del saldo |
| Avisos | `markNotificationRead`, `markAllNotificationsRead` | Con sesión | Solo avisos propios (`userId` en el filtro) |
| Denuncias | `createReport` | Con sesión | Nunca lo propio, una vez por contenido, límite de denuncias |
| Resumen de opiniones | `summarizeProviderReputation` | Con sesión (**nuevo**) | Cuenta activa, límite de IA |
| Moderación | `resolveDispute`, `resolveReport` | Solo `ADMIN` | `requireAdminUser` consulta el rol en la base de datos; la disputa se reclama de forma atómica |

### 8.2. Rutas

| Ruta | Quién | Protección |
| :--- | :--- | :--- |
| `GET /api/notifications` | Con sesión | Solo avisos propios; `no-store` |
| `GET /api/profile/export` | Con sesión | Solo los datos propios; `no-store` |
| `GET /api/certificates/[id]/pdf` | Con sesión | Solo el titular; `no-store` |
| `GET /api/exchanges/[id]/calendar.ics` | Con sesión | Solo las dos partes (`403` si no) |
| `GET /api/universities/[id]/centers` | Pública | Catálogo oficial de centros, sin datos personales |
| `/api/cron/remind-pending-exchanges`, `/api/cron/telegram-weekly-digest` | Planificador | `Authorization: Bearer CRON_SECRET` en tiempo constante; sin secreto configurado responden `500` |
| `POST /api/telegram/webhook` | Telegram | Cabecera secreta en tiempo constante; sin secreto, `500` |
| `GET /auth/callback` | Google | Intercambio PKCE; cuentas anonimizadas fuera |
| `GET /auth/confirm` | Enlace del correo | `verifyOtp` de un solo uso; cuentas anonimizadas fuera |

Las páginas de `/admin` llaman también a `requireAdminUser`.

### 8.3. Secretos

- En el navegador solo están las variables `NEXT_PUBLIC_` (dirección y clave pública de Supabase, dirección de la aplicación y nombre del bot). Next.js nunca incluye las demás en lo que envía al navegador.
- Comprobado en el build: los valores de la clave secreta de Supabase, la de Gemini, el token de Telegram y las direcciones de la base de datos no aparecen en ningún archivo de `.next/static`.
- Ningún componente de cliente lee variables secretas.

---

## 9. Pruebas

34 pruebas nuevas en `tests/security/` (cabeceras, longitudes, Gemini y límites de uso), `tests/moderation/workshop-disputes.test.ts` y `tests/logic/workshop-rules.test.ts`. En total, **274**. Gemini se simula siempre: ninguna prueba llama al servicio real.

Comprobaciones de que las pruebas detectan los fallos: sin el bloqueo de los límites de uso, 15 de 15 peticiones simultáneas pasaban en lugar de 10, y la prueba falla. Las pruebas de la disputa de taller fallaban antes del arreglo (1 h y 0,5 h para el ponente).

Además: `tsc`, ESLint y `npm run build` sin errores, `check:mobile` sin errores y el esquema igual al de Supabase.

---

## 10. Pendiente para el Despliegue (Hito 12)

*Todo resuelto en el Hito 12 ([`HITO12.md`](./HITO12.md)).*

1. Configurar `CRON_SECRET` y `TELEGRAM_WEBHOOK_SECRET` en el servidor: sin ellos, los procesos programados y el webhook responden `500`. ✅
2. Añadir la dirección de producción a las *Redirect URLs* de Supabase. ✅
3. HTTPS y dominio (HSTS ya se envía en producción). ✅ Vercel sirve la aplicación por HTTPS en `banco-tiempo-tfm.vercel.app`.
4. Credenciales de demostración del README: se mantienen, porque son de usuarios ficticios.
5. Comprobar la campana en tiempo real con dos cuentas en la versión desplegada. ✅
