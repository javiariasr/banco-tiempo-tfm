# Documentación Técnica — Hito 7: Agilidad, Conexión y Comunidad

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Ramas de trabajo:** `feat/hito7-transferencia-p2p` → `feat/hito7-disponible-hoy` → `feat/hito7-onboarding-1clic` → `feat/hito7-quick-slots` → `feat/hito7-smart-matching` → `feat/hito7-notificaciones-telegram` → `feat/hito7-cierre` (encadenadas)  
**Etiqueta de versión:** `v0.7.0-hito7` (en `dev`)  
**Estado:** ✅ Completado. Quedan comprobaciones manuales con el bot real de Telegram (apartado 8).

---

## 1. Resumen Ejecutivo

El Hito 7 parte de la especificación [`docs/planificacion/ESPECIFICACION_HITOS_6_Y_7.md`](./planificacion/ESPECIFICACION_HITOS_6_Y_7.md). Su objetivo es reducir el esfuerzo de cada paso: publicar, encontrar a alguien, acordar una hora, agradecer y enterarse de lo que pasa.

| Bloque | Contenido | Estado |
| :--- | :--- | :--- |
| **7.6** | Transferir horas entre compañeros | ✅ |
| **7.3** | «Disponible hoy» en el perfil y como filtro del catálogo | ✅ |
| **7.1** | Ideas de servicio listas para publicar en 1 clic | ✅ |
| **7.2** | Propuesta rápida de horario en el chat | ✅ |
| **7.4** | Recomendaciones y cadena de intercambio de 3 personas | ✅ |
| **7.5** | Avisos por Telegram con acciones rápidas | ✅ |

Las funciones se integran en pantallas que ya existían (`/`, `/profile`, `/exchanges/[id]` y `/users/[id]`): la barra de navegación no tiene enlaces nuevos.

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Asientos de las transferencias | Importe siempre **positivo**; el tipo (`PEER_TRANSFER_OUT` / `PEER_TRANSFER_IN`) da el signo, como en el resto del libro mayor. |
| Huecos propuestos | `DateTime[]` y un `enum` de estado, en lugar del JSON y el texto libre de la especificación: los valida la base de datos. |
| Propuesta repetida | La anterior pasa a «sustituida»; nunca hay dos propuestas abiertas en un intercambio. |
| Ideas de servicio | Publicar en 1 clic **y** «Editar antes de publicar». |
| Cadena de intercambio | Se muestra una sola, la mejor. Solo informa: cada paso es un intercambio normal. |
| Telegram | Nunca se pide ni se guarda el teléfono. En local se usa `getUpdates`; el webhook está programado y se registrará al desplegar. |
| Horas de silencio | Los avisos de esa franja no se envían después: quedan en la campana de la web. Hora de Madrid, de 1 a 12 horas. |

---

## 3. Bloques de trabajo

### 3.1. Bloque 7.6 — Transferir horas entre compañeros

Desde el perfil público de otra persona, «Transferir horas» envía de **0,5 a 3 h**, en tramos de media hora, con un motivo de 5 a 140 caracteres. Sirve para agradecer un favor que no pasó por un anuncio.

Las reglas se comprueban en el servidor, en una transacción con la fila de quien envía bloqueada (`FOR UPDATE`):

- haber completado al menos un intercambio o taller;
- no superar **3 h cada 24 horas**;
- tener saldo suficiente;
- no enviarse horas a uno mismo ni a una cuenta borrada.

Se crean dos asientos, uno por persona, y la auditoría del libro mayor los incluye. La otra persona se guarda como relación (`Transaction.counterpartId`) y no como texto: si borra su cuenta, se ve «Usuario eliminado» y desaparece el motivo que escribió.

### 3.2. Bloque 7.3 — «Disponible hoy»

Un botón en `/profile` avisa de que se puede ayudar ese mismo día. Dura **hasta las 23:59 de Madrid o 6 horas**, lo que llegue antes. La hora la calcula el servidor y caduca al compararla con la actual, sin procesos programados. Se ve como etiqueta en las tarjetas, en la ficha y en el perfil, y el catálogo tiene el filtro «Disponibles hoy» (`/?hoy=1`).

| Transferir horas | Disponible hoy | Ideas de servicio |
| :---: | :---: | :---: |
| ![Transferir horas](./img/hito7/movil-transferir.png) | ![Disponible hoy](./img/hito7/movil-disponible-hoy.png) | ![Ideas de servicio](./img/hito7/movil-ideas.png) |

### 3.3. Bloque 7.1 — Ideas de servicio en 1 clic

El bloque «Empieza en 10 segundos» de `/profile` propone **tres servicios** según la universidad, el centro y la biografía. Aparece abierto para quien no tiene servicios activos y plegado para el resto.

- Las ideas las genera Gemini con un esquema JSON estricto, y se validan de nuevo en el servidor.
- Si Gemini falla, no hay clave o **tarda más de 8 segundos**, se muestran ideas de reserva elegidas por palabras clave. El límite se añadió en el cierre, al medir respuestas de entre 13 y 76 segundos.
- No se repiten los títulos ya publicados ni las ideas ya vistas.

### 3.4. Bloque 7.2 — Propuesta rápida de horario

En el chat de un intercambio activo, «Proponer horario» envía de **1 a 3 huecos**, entre 30 minutos y 90 días después. La otra persona elige uno con un toque o pulsa «Ninguno me va». Aceptar fija la fecha del intercambio, que ya alimentaba el recordatorio y el archivo `.ics`. La transacción bloquea el intercambio, de forma que dos pulsaciones a la vez no pueden fijar dos fechas.

### 3.5. Bloque 7.4 — Recomendaciones y cadena de 3 personas

La portada muestra, solo con sesión y si hay algo que enseñar:

- **«Recomendado para ti»**: hasta cuatro servicios o peticiones, cada uno con su motivo (mismo centro, misma universidad, «puedes ayudar»…).
- **«Cadena de intercambio detectada»**: tres personas que pueden ayudarse en círculo aunque ninguna pareja encaje entre sí.

El cálculo (`src/lib/matching-core.ts`) es una función pura y no usa IA. Una persona puede ayudar a otra si un servicio y una petición comparten **categoría y al menos una palabra**, sin tildes, palabras vacías ni plurales; si los dos son presenciales, también la universidad. Se puntúa por palabras en común y cercanía. Si el cálculo falla, la portada se muestra sin estas secciones.

| Cadena de 3 personas | Propuesta de horario | Avisos en Telegram |
| :---: | :---: | :---: |
| ![Cadena de intercambio](./img/hito7/movil-cadena.png) | ![Propuesta de horario](./img/hito7/movil-horarios.png) | ![Telegram](./img/hito7/movil-telegram.png) |

### 3.6. Bloque 7.5 — Avisos por Telegram

**Vincular la cuenta.** «Conectar con Telegram» abre el bot con un enlace de un solo uso que dura 30 minutos. Para quien usa Telegram Web, que no abre esos enlaces, la tarjeta ofrece el mensaje `/start …` listo para copiar. `/stop` desvincula.

**Avisos.** Los de la campana se copian a Telegram con `after()`, cuando la respuesta ya se ha enviado, y se vuelven a leer de la base de datos: nunca se avisa de una operación deshecha. Las solicitudes llevan **Aceptar** y **Rechazar**, y las propuestas de horario, un botón por hueco. La lógica es la misma que en la web (`src/lib/exchange-actions.ts`).

**Seguridad.**

- Del enlace solo se guarda el hash SHA-256.
- Un chat solo puede estar vinculado a una cuenta, y quien pulsa un botón se identifica por su id de Telegram.
- El webhook exige una cabecera secreta, comparada en tiempo constante.
- Una segunda pulsación responde que la solicitud ya no está pendiente.

**Conexión.** Node solo esperaba 250 ms para conectar y algún mensaje se perdía. Ahora espera 3 segundos y reintenta una vez, solo si no llegó a conectar, para no duplicar mensajes.

**Resumen semanal.** `GET /api/cron/telegram-weekly-digest` envía las recomendaciones del 7.4. Está protegido con `CRON_SECRET` y **sin programar** hasta el despliegue.

---

## 4. Modelo de datos

Todos los cambios son **aditivos** y se aplicaron con `prisma db push`.

| Tabla | Campos nuevos |
| :--- | :--- |
| `User` | `availableTodayUntil`, `telegramChatId` (único), `telegramLinkTokenHash` (único), `telegramLinkExpires`, `telegramNotifyEvents`, `telegramWeeklyDigest`, `telegramQuietStartHour`, `telegramQuietEndHour` |
| `Message` | `type`, `proposedSlots DateTime[]`, `selectedSlot`, `proposalStatus` |
| `Transaction` | `counterpartId` |

Valores nuevos en los enums: `PEER_TRANSFER_OUT` y `PEER_TRANSFER_IN` (asientos); `HOURS_RECEIVED`, `SCHEDULE_PROPOSED` y `SCHEDULE_DECLINED` (avisos). Son nuevos `MessageType` y `ScheduleProposalStatus`.

La exportación de datos, el borrado de la cuenta y la Política de Privacidad del Hito 6 cubren los campos nuevos.

---

## 5. Configuración

La plantilla [`.env.example`](../.env.example) contiene todas las variables, sin valores.

| Variable | Uso |
| :--- | :--- |
| `TELEGRAM_BOT_TOKEN` | Token de @BotFather. Solo servidor. Si falta, Telegram funciona en **modo simulado**: los mensajes se escriben en la consola. |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Nombre del bot, sin `@`. |
| `TELEGRAM_WEBHOOK_SECRET` | Secreto del webhook. Solo hace falta al desplegar. |
| `NEXT_PUBLIC_APP_URL` | Dirección pública de los botones «Abrir en ChronoShare». Con `localhost` se omiten, porque Telegram los rechaza. |

Para usar el bot en local hay que tener dos procesos en marcha: `npm run dev` y `npm run telegram:poll`.

---

## 6. Datos de demostración

Todos los scripts son **solo aditivos**.

| Script | Qué hace |
| :--- | :--- |
| `npm run seed:demo-transferencias` | Transferencias de horas entre cuentas de demostración. |
| `npm run seed:demo-disponible-hoy` | Marca cuatro cuentas como disponibles. Caduca: ejecutarlo el mismo día de la demo. |
| `npm run seed:demo-horarios` | Propuesta de horario pendiente en el chat de la cuenta de evaluación. Los huecos caducan. |
| `npm run seed:demo-cadena` | Tres peticiones que forman una cadena con la cuenta de evaluación. |
| `npm run telegram:simulate` | Simula los mensajes y botones de Telegram sin bot. |

---

## 7. Validación técnica

Comprobaciones del cierre (13 de diciembre de 2026), sobre el build de producción:

- **Libro mayor**: 35 cuentas y 307 asientos, **0 discrepancias**, y la masa global de horas cuadra.
- **Móvil** (`npm run check:mobile`): 108 comprobaciones sin errores y 7 avisos de zona táctil pequeña.
- `npm run lint` y `npm run build` limpios.
- **Telegram**: vinculación con el bot real comprobada. El reintento se probó simulando los cortes, además de 30 conexiones reales sin fallos.

---

## 8. Pendiente

1. **Probar a mano con el bot real**: aceptar y rechazar desde Telegram, horas de silencio y `/stop`. Estos casos se han comprobado en modo simulado.
2. **Al desplegar**: registrar el webhook y programar el resumen semanal.
3. **Tiempo de respuesta de Gemini**: mientras tarde más de 8 segundos se verán las ideas de reserva. Los otros dos usos de la IA (mejorar un anuncio y resumir la reputación) no tienen límite de espera.
