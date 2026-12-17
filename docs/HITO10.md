# Documentación Técnica — Hito 10: Recuperar la Contraseña por Correo

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de trabajo:** `feat/hito10-recuperar`  
**Etiqueta de versión:** `v0.10.0-hito10` (en `dev`)  
**Estado:** ✅ Completado.

---

## 1. Resumen Ejecutivo

El Hito 10 añade el primer correo que envía ChronoShare: el enlace de **«¿Has olvidado tu contraseña?»**. Era uno de los bloques que el Hito 6 dejó aplazados por necesitar correo ([`HITO6.md`, apartado 8](./HITO6.md#8-pendiente-lo-que-necesita-correo)).

Se ha elegido a propósito la solución más sencilla que funciona: el correo lo envía **Supabase Auth** a través de una **cuenta de Gmail** conectada por SMTP. No hay que pagar ningún servicio ni configurar un dominio propio. El resto de mejoras del correo quedan descritas en el apartado 7 para quien quiera continuarlas.

| Bloque | Contenido | Estado |
| :--- | :--- | :---: |
| **10.1** | «¿Has olvidado tu contraseña?»: pedir el enlace, abrirlo y elegir una contraseña nueva | ✅ |
| **10.2** | Envío real: Supabase Auth con SMTP de Gmail y plantilla en español | ✅ |
| **10.3** | Pruebas, documentación y nota de mejoras en el README | ✅ |

Se ha probado con un correo real: el enlace llega, se abre y la contraseña nueva funciona.

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Alcance | Solo recuperar la contraseña. Es lo que bloquea a una persona que olvida su contraseña; lo demás es comodidad. |
| Quién envía el correo | Supabase Auth, con su plantilla «Reset password». La aplicación no guarda ninguna credencial de correo. |
| Servidor de correo | Gmail por SMTP, con una contraseña de aplicación de Google que solo está en el panel de Supabase. Gratis y suficiente para el TFM (unos 500 correos al día). |
| Cómo se valida el enlace | `verifyOtp` con el `token_hash` del correo, no el intercambio PKCE. Así funciona aunque el correo se abra en otro navegador o dispositivo. |
| A dónde lleva el enlace | A la instalación que lo pidió (`redirectTo`), no a la *Site URL* de Supabase. El mismo proyecto sirve para local y para producción. |
| Respuesta al pedir el enlace | Siempre la misma, exista o no la cuenta, para no revelar qué correos están registrados. |
| Después de cambiarla | Se cierran todas las sesiones de la cuenta y se vuelve al acceso con un aviso. |
| «Confirm email» de Supabase | Desactivado. El alta actual crea la cuenta de ChronoShare al momento; activarlo exigiría rehacer el registro. |

---

## 3. Funcionamiento

1. En el acceso, el enlace **«¿Has olvidado tu contraseña?»** lleva a `/recuperar-contrasena`.
2. La persona escribe su correo. La acción de servidor comprueba que hay una cuenta activa de ChronoShare con ese correo (sin distinguir mayúsculas) y, si la hay, llama a `resetPasswordForEmail` con `redirectTo = <origen>/auth/confirm`. En cualquier caso la pantalla muestra el mismo mensaje.
3. Supabase envía el correo. El enlace es `<origen>/auth/confirm?token_hash=…&type=recovery` y caduca en una hora.
4. `/auth/confirm` valida el token con `verifyOtp`, que abre una sesión. Si el token no vale, ya se usó o la cuenta está anonimizada, vuelve a `/recuperar-contrasena` con el aviso «El enlace no es válido o ha caducado».
5. `/nueva-contrasena` pide la contraseña dos veces (mínimo 6 caracteres, como en el alta) y la guarda con `updateUser`.
6. Se cierran todas las sesiones (`signOut({ scope: 'global' })`) y se vuelve a `/login` con el aviso «Contraseña cambiada».

| Archivo | Papel |
| :--- | :--- |
| `src/app/recuperar-contrasena/` | Página y acción para pedir el enlace |
| `src/app/auth/confirm/route.ts` | Valida el enlace del correo |
| `src/app/nueva-contrasena/` | Página y acción para guardar la contraseña |
| `src/lib/password-reset.ts` | Textos y comprobaciones comunes |
| `src/app/login/` | Enlace «¿Has olvidado tu contraseña?» y aviso final |

<p>
  <img src="./img/hito10/movil-login-olvidada.png" alt="Acceso con el enlace ¿Has olvidado tu contraseña?" width="260">
  <img src="./img/hito10/movil-recuperar-enviado.png" alt="Enlace pedido" width="260">
  <img src="./img/hito10/movil-recuperar-enlace-caducado.png" alt="Enlace caducado" width="260">
</p>

Las cuentas que entran con Google no tienen contraseña; la página lo recuerda y remite a «Continuar con Google».

---

## 4. Configuración en Supabase

Se hace una vez, en el panel del proyecto. No hay que añadir nada al `.env`.

1. **Cuenta de Gmail** dedicada al proyecto, con la verificación en dos pasos activada y una contraseña de aplicación (`myaccount.google.com/apppasswords`). Esa contraseña solo se escribe en el paso siguiente.
2. **Authentication → Emails → SMTP Settings:** activar *custom SMTP* con host `smtp.gmail.com`, puerto `465`, usuario y remitente la dirección de Gmail, nombre del remitente `ChronoShare`.
3. **Authentication → Rate Limits:** subir el envío de correos a 30 por hora.
4. **Authentication → URL Configuration → Redirect URLs:** incluir `http://localhost:3000/**` y, al desplegar, la dirección de producción con `/**`. Si una dirección no está en la lista, Supabase usa la *Site URL* y el enlace no funciona.
5. **Authentication → Emails → Templates → Reset password:** asunto «Restablece tu contraseña de ChronoShare» y este cuerpo:

   ```html
   <h2>Restablecer la contraseña</h2>
   <p>Hola:</p>
   <p>Hemos recibido una petición para cambiar la contraseña de tu cuenta de ChronoShare. Pulsa el enlace para elegir una nueva:</p>
   <p><a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery">Elegir una contraseña nueva</a></p>
   <p>El enlace caduca en una hora y solo se puede usar una vez.</p>
   <p>Si no lo has pedido tú, ignora este correo: tu contraseña no cambia.</p>
   <p>ChronoShare</p>
   ```

6. **Authentication → Sign In / Providers:** *Confirm email* desactivado; en *Email*, *Email OTP Expiration* = `3600`.

Sin el paso 2, Supabase usa su servidor de pruebas, que solo envía unos pocos correos por hora y solo a miembros del proyecto.

Si no llega el correo: la terminal de `npm run dev` muestra los errores con el prefijo `[recuperar contraseña]`, y Supabase los registra en **Logs → Auth**.

---

## 5. Seguridad

- **No revela qué correos tienen cuenta:** la respuesta es igual para un correo registrado, uno desconocido o uno anonimizado.
- **Cuentas borradas:** una cuenta anonimizada no recibe el correo y, si tuviera un enlace antiguo, `/auth/confirm` lo rechaza y cierra la sesión.
- **Enlace de un solo uso** y con caducidad de una hora (lo controla Supabase).
- **Tras el cambio se cierran todas las sesiones**, también las de otros dispositivos, por si alguien había entrado con la contraseña antigua.
- **Ninguna credencial en el código:** la contraseña de Gmail solo está en el panel de Supabase.
- **Límites de envío:** los de Supabase (un correo por minuto y cuenta, y el máximo por hora del paso 3).

---

## 6. Pruebas

`tests/moderation/password-reset.test.ts` añade **10 pruebas** (240 en total), con el Auth simulado de `tests/helpers/session.ts`, que ahora también imita `resetPasswordForEmail`, `verifyOtp` y `updateUser`. Ninguna envía correos ni toca Supabase.

| Qué se comprueba |
| :--- |
| Se pide el enlace para una cuenta activa, sin distinguir mayúsculas y con `redirectTo` a `/auth/confirm` |
| Un correo desconocido o anonimizado recibe la misma respuesta y no provoca envío |
| Un correo mal escrito muestra el error |
| Un enlace válido lleva a `/nueva-contrasena` y no se puede usar dos veces |
| Un enlace falso, de otro tipo o sin token se rechaza |
| El enlace de una cuenta anonimizada se rechaza |
| Tras el cambio se entra con la contraseña nueva y no con la antigua |
| Contraseña corta, contraseñas distintas o igual a la anterior: error claro |
| Sin sesión, `/nueva-contrasena` no cambia nada |

Además: `tsc`, ESLint y `npm run build` sin errores, revisión de las pantallas a 390 px y prueba real con Gmail.

---

## 7. Mejoras posibles del correo

Quedan fuera de este hito y cualquiera puede continuarlas:

1. **Verificación del correo universitario con código (OTP)** — bloque 6.1 del Hito 6. Supabase ya envía el código; faltaría la pantalla para introducirlo y marcar la cuenta como verificada.
2. **Acceso con enlace mágico** — bloque 6.3 del Hito 6. Reutiliza `/auth/confirm` con `type=magiclink` y otra plantilla.
3. **Confirmar el correo al registrarse** (*Confirm email*). Exige que la cuenta de ChronoShare se cree después de confirmar, no en el alta.
4. **Proveedor de correo con dominio propio** (Resend, Brevo, Amazon SES…), con SPF, DKIM y DMARC, para que los correos no acaben en «no deseado» y para pasar del límite de Gmail.
5. **Avisos de la aplicación por correo** (solicitudes, mensajes, recordatorios), con opción de darse de baja, como ya existe con Telegram.
6. **Plantillas con la identidad visual** de ChronoShare y versión en texto plano.
