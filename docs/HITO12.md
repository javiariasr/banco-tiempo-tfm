# Documentación Técnica — Hito 12: Despliegue y Versión Final

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Producción:** https://banco-tiempo-tfm.vercel.app  
**Ramas de trabajo:** `feat/hito12-despliegue` y `feat/hito12-version-final`  
**Etiqueta de versión:** `v1.0.0` (en `main`)  
**Estado:** ✅ Completado.

---

## 1. Resumen Ejecutivo

ChronoShare se publica en **Vercel**, que despliega automáticamente la rama `main` (sin vistas previas de otras ramas). La base de datos, la autenticación y el tiempo real siguen en **Supabase**.

Al empezar el hito, `main` contenía la primera versión de la aplicación, anterior al Hito 2, y estaba 114 commits por detrás de `dev`, aunque compartía la misma base de datos. Este hito preparó lo que faltaba, publicó la versión completa el 17 de diciembre de 2026 y la comprobó en producción.

| Bloque | Contenido | Estado |
| :--- | :--- | :---: |
| **12.1** | `vercel.json` con las tareas programadas, script del webhook de Telegram y esta guía | ✅ |
| **12.2** | Configuración en los paneles de Vercel y Supabase | ✅ |
| **12.3** | Publicar: `dev` → `main`, webhook de Telegram y comprobaciones | ✅ |
| **12.4** | Documentación final y versión `v1.0.0` | ✅ |

---

## 2. Tareas Programadas

`vercel.json` programa las dos rutas que ya existían. Vercel Cron las llama con `GET` y añade la cabecera `Authorization: Bearer <CRON_SECRET>`, que es la que comprueban.

| Ruta | Cuándo (hora UTC) | Qué hace |
| :--- | :--- | :--- |
| `/api/cron/remind-pending-exchanges` | Todos los días a las 8:00 | Avisa una vez de las solicitudes pendientes desde hace más de 72 h |
| `/api/cron/telegram-weekly-digest` | Los lunes a las 8:00 | Resumen semanal por Telegram a quien lo tenga activado |

Las 8:00 UTC son las 9:00 en invierno y las 10:00 en verano en España. En el plan gratuito, Vercel solo admite tareas diarias como mucho y puede lanzarlas en cualquier momento dentro de esa hora.

---

## 3. Configuración en Vercel (12.2)

**Vercel → proyecto `banco-tiempo-tfm` → Settings → Environment Variables.** Cada variable, en el entorno **Production**.

| Variable | Valor |
| :--- | :--- |
| `DATABASE_URL` | La del `.env` (puerto 6543, con `pgbouncer=true`) |
| `DIRECT_URL` | La del `.env` (puerto 5432) |
| `NEXT_PUBLIC_SUPABASE_URL` | La del `.env` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | La del `.env` |
| `SUPABASE_SECRET_KEY` | La del `.env` |
| `GEMINI_API_KEY` | La del `.env` |
| `TELEGRAM_BOT_TOKEN` | La del `.env` |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | La del `.env` (sin @) |
| `NEXT_PUBLIC_APP_URL` | `https://banco-tiempo-tfm.vercel.app` |
| `CRON_SECRET` | **Nuevo.** Se genera en la terminal con `openssl rand -hex 32` |
| `TELEGRAM_WEBHOOK_SECRET` | **Nuevo.** Otro valor generado con `openssl rand -hex 32` |

- `TELEGRAM_WEBHOOK_SECRET` se copia también en el `.env` local: el script que registra el webhook lo necesita, y tiene que ser el mismo.
- `CRON_SECRET` solo hace falta en Vercel.
- Los secretos se pegan solo en el panel de Vercel y en el `.env` (que no se sube a GitHub). Nunca en el código, en la documentación ni en mensajes.
- Las variables `NEXT_PUBLIC_` se incluyen al construir la aplicación: si se cambian después, hay que volver a desplegar.
- En Vercel, las variables `NEXT_PUBLIC_` tienen que ser de tipo **Config**: no admite el tipo *Secret* para variables que llegan al navegador. Una variable guardada como *Secret* no se puede pasar a *Config*: hay que borrarla y crearla de nuevo. Las otras siete son de tipo *Secret*.
- Sin `CRON_SECRET` ni `TELEGRAM_WEBHOOK_SECRET`, las tareas programadas y el webhook responden `500` y no hacen nada.

---

## 4. Configuración en Supabase (12.2)

**Authentication → URL Configuration:**

- **Site URL:** `https://banco-tiempo-tfm.vercel.app` (ya estaba así).
- **Redirect URLs:** añadir `https://banco-tiempo-tfm.vercel.app/**` y mantener `http://localhost:3000/**` para seguir trabajando en local.

Con eso funcionan en producción el acceso con Google (vuelve a `/auth/callback`) y el enlace de recuperación de la contraseña (vuelve a `/auth/confirm`, Hito 10). Si una dirección no está en la lista, Supabase usa la *Site URL*.

En Google Cloud no hay que cambiar nada: Google devuelve a Supabase, y Supabase a la aplicación.

---

## 5. Publicar (12.3)

1. Unir `dev` a `main` y subirlo. Vercel construye y publica automáticamente (`prisma generate && next build`).
2. Registrar el webhook de Telegram, con el `TELEGRAM_WEBHOOK_SECRET` en el `.env` local:

   ```bash
   npm run telegram:webhook -- set https://banco-tiempo-tfm.vercel.app
   npm run telegram:webhook -- info     # comprobar que está registrado y sin errores
   ```

   Telegram entrega los mensajes del bot o por webhook o por consulta, no las dos cosas. Con el webhook registrado, `npm run telegram:poll` deja de recibir mensajes. Para volver a probar en local: `npm run telegram:webhook -- delete`.

3. Comprobaciones en producción (apartado 6).

---

## 6. Comprobaciones en Producción

Después de publicar (`main` en `a6f190a`, desplegado por Vercel en unos dos minutos):

| Comprobación | Resultado |
| :--- | :---: |
| Páginas públicas (portada, acceso, recuperar contraseña, privacidad, términos, cookies, impacto, verificación) | ✅ `200` |
| Diseño nuevo y enlace «¿Has olvidado tu contraseña?», revisados a 390 px | ✅ |
| Siete cabeceras de seguridad, incluida HSTS | ✅ |
| Páginas con sesión o de moderación sin sesión: llevan al acceso sin mostrar datos | ✅ |
| `/api/notifications` sin sesión | ✅ `401` |
| Tareas programadas y webhook sin el secreto: `401` (con el secreto sin configurar serían `500`) | ✅ |
| Webhook de Telegram registrado; un mensaje al bot recibe respuesta y Telegram no anota errores | ✅ |
| Acceso con correo y contraseña, y con Google | ✅ |
| Recuperación de la contraseña: el enlace del correo lleva a producción | ✅ |
| Campana en tiempo real | ✅ |

Las comprobaciones con sesión las hizo la persona autora con su propia cuenta.

---

## 7. Estado Final

| | |
| :--- | :--- |
| Hitos | 1 a 12 completados |
| Pruebas automáticas | 280, en GitHub Actions a cada subida a `dev` |
| `npm audit` | Sin avisos |
| Producción | https://banco-tiempo-tfm.vercel.app, desde `main` |
| Versión | `v1.0.0` |

Mejoras posibles que quedan descritas para quien quiera continuar el proyecto: las del correo ([`HITO10.md`](./HITO10.md#7-mejoras-posibles-del-correo)) y las pruebas que aún faltan ([`HITO9.md`](./HITO9.md#9-pendiente)).
