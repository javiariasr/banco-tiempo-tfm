# Documentación Técnica — Hito 3: Comunicación, Moderación y Comunidad

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de integración:** `dev`  
**Etiqueta de versión prevista:** `v0.3.0-hito3` (se aplicará al cerrar el hito completo)  
**Estado:** Bloques 3.1 a 3.6 completados; el 3.5 está en su rama, pendiente de integrarse en `dev`

---

## 1. Resumen Ejecutivo

El **Hito 3** dota a **ChronoShare** de los mecanismos que una comunidad real necesita para funcionar sin fricción: comunicación proactiva entre las partes (notificaciones en tiempo real y agenda), resolución de conflictos con arbitraje humano (disputas y consola de moderación) y, en los bloques siguientes, nuevas formas de participación (demanda inversa, analítica de impacto y talleres grupales).

El hito se desarrolla en cinco bloques secuenciales, cada uno en su propia rama `feat/hito3-*` integrada en `dev` tras validarse con `npm run build`:

| Bloque | Contenido | Rama | Estado |
| :--- | :--- | :--- | :--- |
| 3.1 | Notificaciones in-app en tiempo real y agenda (`.ics` + Google Calendar) | `feat/hito3-notificaciones-agenda` | ✅ Completado |
| 3.2 | Disputas, consola de administración y recordatorio de 72 h | `feat/hito3-disputas-moderacion` | ✅ Completado |
| 3.3 | Tablón de demanda inversa («Busco ayuda») | `feat/hito3-demanda-inversa` | ✅ Completado |
| 3.4 | Dashboard de impacto (`/impact`) e insignias verificables | `feat/hito3-impacto-insignias` | ✅ Completado |
| 3.5 | Talleres grupales (1-a-N) y Fondo Comunitario | `feat/hito3-talleres-grupales` | ✅ Completado |
| 3.6 | RLS, auditoría del libro mayor y denuncias de contenido (se adelanta al 3.5) | `feat/hito3-moderacion-auditoria` | ✅ Completado |

---

## 2. Credenciales de Evaluación

> ⚠️ **Solo para la evaluación académica del TFM.** Estas credenciales se publican en claro de forma intencionada para que el tribunal pueda acceder a todas las funcionalidades. Se eliminarán o cambiarán al finalizar la evaluación. **No deben reutilizarse en ningún entorno real.**

| Rol | Email | Contraseña | Acceso adicional |
| :--- | :--- | :--- | :--- |
| Administrador (`ADMIN`) | `admin@gmail.com` | `123456` | Consola de moderación `/admin/disputes` |

**Cómo se concede el rol de administrador:** el rol no se puede obtener desde la interfaz. Se asigna directamente en base de datos actualizando el campo `role` del usuario, por ejemplo desde Prisma Studio (`npx prisma studio`) o desde el editor SQL de Supabase:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'admin@gmail.com';
```

---

## 3. Bloque 3.1 — Notificaciones in-app y Agenda

### 3.1.1. Modelo de datos

Nuevo modelo `Notification` y enumerado `NotificationType` en `prisma/schema.prisma`:

* **`Notification`:** `id`, `type`, `title`, `body`, `link` (ruta interna opcional a la que lleva la notificación), `isRead` (por defecto `false`), `createdAt` y `userId` (destinatario, `onDelete: Cascade`). Índices compuestos `[userId, isRead]` y `[userId, createdAt]` para el contador de no leídas y el listado cronológico.
* **`NotificationType`:** `EXCHANGE_REQUESTED`, `EXCHANGE_ACCEPTED`, `EXCHANGE_COMPLETED`, `EXCHANGE_CANCELLED`, `EXCHANGE_SCHEDULED`, `NEW_MESSAGE`, `NEW_REVIEW` (más los tipos del Bloque 3.2: `EXCHANGE_DISPUTED`, `DISPUTE_RESOLVED`, `EXCHANGE_PENDING_REMINDER`).
* **`Exchange.scheduledAt`:** fecha y hora acordadas para la sesión.

### 3.1.2. Emisión de notificaciones

* **Servicio único (`src/lib/notifications.ts`):** la función `createNotification(input, db)` acepta tanto el cliente Prisma global como un cliente transaccional (`Prisma.TransactionClient`). Así la notificación se crea **dentro de la misma transacción** que la operación que la origina: si el intercambio falla, tampoco se emite el aviso.
* **Puntos de emisión:** solicitud de intercambio, aceptación, completado (con las horas cobradas), cancelación (a la contraparte), programación de fecha, nuevo mensaje de chat y nueva reseña.

### 3.1.3. Campana de notificaciones (`NotificationBell.tsx`)

* **Renderizado inicial en servidor:** `Navbar` obtiene las 15 notificaciones más recientes y el contador de no leídas y los pasa como estado inicial, de modo que la campana es correcta incluso sin JavaScript de tiempo real.
* **Tiempo real con Supabase Realtime:** el componente se suscribe al canal `notifications:<userId>` (eventos `postgres_changes` de inserción y actualización filtrados por usuario) y refresca la lista sin recargar la página.
* **Fallback:** `GET /api/notifications` devuelve el estado actualizado (`Cache-Control: private, no-store`) y requiere sesión activa (401 en caso contrario).
* **Lectura:** las *Server Actions* `markNotificationRead` y `markAllNotificationsRead` (`src/app/notifications/actions.ts`) solo modifican notificaciones del usuario autenticado.

### 3.1.4. Agenda del intercambio

* **Programación (`ScheduleForm.tsx` + `scheduleExchange`):** cualquiera de las dos partes puede fijar la fecha mientras el intercambio está `PENDING` o `ACCEPTED`; la otra parte recibe una notificación `EXCHANGE_SCHEDULED`.
* **Google Calendar:** con el intercambio `ACCEPTED` y fecha fijada, `/exchanges/[id]` muestra el botón *«Añadir a Google Calendar»* generado por `buildGoogleCalendarUrl` (`src/lib/calendar.ts`).
* **Descarga estándar RFC 5545:** `GET /api/exchanges/[id]/calendar.ics` genera un fichero `.ics` compatible con Outlook, Apple Calendar, etc. Solo lo pueden descargar las dos partes (403 a terceros) y solo si el intercambio está `ACCEPTED` con fecha (400 en otro caso).

---

## 4. Bloque 3.2 — Disputas, Moderación y Recordatorio de 72 h

### 4.1. Modelo de datos

* **`UserRole`** (`USER` | `ADMIN`) y campo `User.role` con valor por defecto `USER`.
* **`Dispute`:** `reason`, `status`, `resolutionNote`, `resolvedAt`, `openedById`, `resolvedById` y `exchangeId` **único** (como máximo una disputa por intercambio).
* **`DisputeStatus`:** `OPEN`, `RESOLVED_REFUND`, `RESOLVED_RELEASE`, `RESOLVED_SPLIT`.
* **`Exchange.staleRemindedAt`:** marca de tiempo del recordatorio de 72 h, que garantiza que se envía una sola vez.

### 4.2. Apertura de una disputa (`/exchanges/[id]`)

* Cualquiera de las dos partes puede abrir una incidencia mientras el intercambio está `PENDING` o `ACCEPTED`, indicando un motivo de 10 a 1000 caracteres.
* El intercambio pasa a `DISPUTED` y el **Escrow queda congelado**: ninguna de las partes puede completarlo, cancelarlo, aceptarlo ni reprogramarlo, porque todas esas acciones exigen `PENDING`/`ACCEPTED`.
* Se notifica a la contraparte y a todos los administradores.

### 4.3. Consola de moderación (`/admin/disputes`)

* **Control de acceso en servidor:** tanto la página como la *Server Action* `resolveDispute` llaman a `requireAdminUser()` (`src/lib/admin.ts`), que comprueba la sesión y el rol `ADMIN` **en base de datos**. Ocultar el enlace en `Navbar` es solo una ayuda de interfaz, no la protección.
* **Resolución atómica en tres vías:**

| Resolución | Estado final del intercambio | Movimiento de horas | Asientos en `Transaction` |
| :--- | :--- | :--- | :--- |
| `RESOLVED_REFUND` | `CANCELLED` | 100 % de vuelta al solicitante | `ESCROW_RELEASE` (solicitante) |
| `RESOLVED_RELEASE` | `COMPLETED` | 100 % al proveedor | `EXPENSE` (solicitante) + `INCOME` (proveedor) |
| `RESOLVED_SPLIT` | `COMPLETED` | 50 % a cada parte | `ESCROW_RELEASE` + `EXPENSE` (solicitante) + `INCOME` (proveedor) |

* En las tres vías se conserva exactamente la masa monetaria: lo que sale de `heldHours` del solicitante es igual a lo que entra en `availableHours` de las partes. Como los costes van en tramos de 0,5 h, el reparto 50/50 siempre es exacto.
* Ambas partes reciben una notificación `DISPUTE_RESOLVED` con la nota del moderador.

### 4.4. Solicitudes pendientes más de 72 h: recordatorio, no caducidad

> **Decisión de diseño:** pasadas 72 h, una solicitud `PENDING` **no caduca ni se cancela automáticamente**. Las horas siguen retenidas en Escrow y la decisión de cancelar queda siempre en manos de las partes. El sistema se limita a recordar.

* **Aviso en interfaz:** `/exchanges` y `/exchanges/[id]` muestran un aviso ámbar con el tiempo transcurrido (`src/lib/exchange-reminders.ts`), con un texto distinto para el solicitante y para el proveedor.
* **Recordatorio único:** el endpoint `/api/cron/remind-pending-exchanges` envía una notificación `EXCHANGE_PENDING_REMINDER` a ambas partes. Marca antes `staleRemindedAt` mediante un `updateMany` condicional, de forma que dos ejecuciones simultáneas del cron no duplican el aviso.
* **Protección:** exige la cabecera `Authorization: Bearer <CRON_SECRET>`, comparada en tiempo constante (`crypto.timingSafeEqual`). Acepta `GET` (Vercel Cron) y `POST` (planificadores externos o `curl`). Ejemplo de invocación manual:

```bash
curl -X POST http://localhost:3000/api/cron/remind-pending-exchanges \
  -H "Authorization: Bearer $CRON_SECRET"
```

### 4.5. Control de concurrencia en las operaciones con horas

Las operaciones que mueven horas se protegen frente a peticiones simultáneas (doble clic, dos pestañas o dos usuarios actuando a la vez) con un patrón **compare-and-set**. La transición de estado es la **primera escritura** de la transacción y se hace con un `UPDATE` condicionado al estado esperado. PostgreSQL bloquea la fila y vuelve a evaluar la condición tras la espera, así que solo una de las peticiones concurrentes tiene éxito. La otra aborta antes de tocar ningún saldo.

* **`transitionExchangeStatus`** (`src/lib/exchange-state.ts`) centraliza este patrón y lo usan aceptar, completar, cancelar, abrir disputa y resolver disputa. Por ejemplo, si el solicitante confirma el servicio en el mismo instante en que la otra parte abre una disputa, solo una de las dos operaciones prospera.
* **Resolución de disputas:** la disputa se reclama con `updateMany({ where: { id, status: OPEN } })` antes de repartir horas, así que un doble envío del formulario no puede pagar dos veces.
* **Retención Escrow al solicitar:** la comprobación de saldo y el descuento son una única operación (`updateMany` con `availableHours >= coste`), lo que impide dejar el saldo en negativo con varias solicitudes simultáneas.

---

## 5. Bloque 3.3 — Tablón de Demanda Inversa («Busco ayuda»)

El marketplace del Hito 2 solo permitía **ofrecer** tiempo. Este bloque añade el sentido inverso: un usuario publica lo que **necesita**, indica cuántas horas está dispuesto a pagar y la comunidad se ofrece. El autor elige a quién y, en ese momento, la petición se convierte en un intercambio normal con Escrow.

### 5.1. Modelo de datos

* **`HelpRequest`:** `title`, `description`, `category`, `modality`, `hoursOffered` (de 0,5 h a 10 h en tramos de 0,5 h), `status` y `requesterId`.
* **`HelpRequestStatus`:** `OPEN` (admite ofertas), `MATCHED` (hay ayudante elegido) y `CLOSED` (cerrada por su autor).
* **`HelpOffer`:** `message` (opcional, hasta 500 caracteres), `status`, `requestId` y `helperId`, con `@@unique([requestId, helperId])`: una persona solo puede tener una oferta por petición.
* **`HelpOfferStatus`:** `PENDING`, `ACCEPTED` y `WITHDRAWN`.
* **`Exchange`:** `serviceId` pasa a ser **opcional** y se añade `helpRequestId`, también opcional. Cada intercambio tiene exactamente uno de los dos. Prisma no permite declarar una restricción `CHECK` con `db push`, así que la regla se garantiza en las *Server Actions*, que son las únicas que crean intercambios. `helpRequestId` no es único: si un intercambio se cancela, la petición puede volver a asignarse.
* **`NotificationType`:** `HELP_OFFER_RECEIVED`, `HELP_OFFER_ACCEPTED` y `HELP_OFFER_NOT_SELECTED`.
* **`src/lib/exchange-display.ts`:** `getExchangeTitle()` y `getExchangeModality()` devuelven el título y la modalidad tanto si el intercambio procede de un servicio como de una petición. Todas las pantallas, notificaciones, asientos contables, la consola de disputas, el cron y el `.ics` usan estas funciones.

### 5.2. Flujo

| Paso | Quién | Efecto |
| :--- | :--- | :--- |
| Publicar (`/help-requests/new`) | Autor | Petición `OPEN`. **No se retienen horas**; solo se comprueba que el autor tenga saldo en ese momento. |
| Ofrecerse (`/help-requests/[id]`) | Cualquier otro usuario | Oferta `PENDING` y notificación al autor. Puede retirarla mientras siga pendiente y volver a ofrecerse después. |
| Aceptar una oferta | Autor | Transacción atómica (ver 5.3). Se crea el `Exchange` **directamente en `ACCEPTED`** y se redirige al intercambio. |
| Resto del ciclo | Ambas partes | Flujo estándar: agenda, chat, confirmación, valoraciones y disputas. |
| Cancelar el intercambio | Cualquiera de las partes | Se devuelve el Escrow, la petición vuelve a `OPEN` y la oferta elegida pasa a `WITHDRAWN`. Las demás ofertas siguen `PENDING`, así que el autor puede elegir a otra persona. |
| Cerrar (`OPEN → CLOSED`) | Autor | Deja de aparecer en el tablón y no admite más ofertas. No se puede cerrar con un intercambio activo. |

> **Decisión de diseño:** las horas se retienen al **aceptar** una oferta, no al publicar. Así no quedan horas bloqueadas en peticiones que nadie responde, en coherencia con el criterio del Bloque 3.2 de no bloquear ni caducar nada automáticamente. Como contrapartida, el autor podría haber gastado su saldo antes de aceptar: en ese caso la aceptación se rechaza con un mensaje claro y la petición sigue abierta.

En los intercambios creados desde una petición, el **autor es el solicitante** (paga) y el **ayudante es el proveedor** (cobra), igual que en un intercambio de servicio. Por eso completar, cancelar y resolver disputas funcionan sin cambios. El intercambio empieza en `ACCEPTED` porque ambas partes ya han expresado su conformidad, y por tanto nunca le afecta el recordatorio de 72 h.

### 5.3. Aceptación atómica y concurrencia

`acceptOffer` (`src/app/help-requests/actions.ts`) ejecuta en una única `prisma.$transaction`, con el mismo patrón *compare-and-set* del apartado 4.5:

1. `HelpRequest`: `OPEN → MATCHED` con `updateMany` condicionado. Es la primera escritura: si el autor acepta dos ofertas a la vez (doble clic o dos pestañas), solo una prospera.
2. `HelpOffer`: `PENDING → ACCEPTED` condicionado, por si el ayudante retira la oferta en ese mismo instante.
3. Retención Escrow con `updateMany` y `availableHours >= hoursOffered`, sin posibilidad de saldo negativo.
4. Creación del `Exchange` (`ACCEPTED`, con `helpRequestId`) y del asiento `ESCROW_HOLD`.
5. Notificación `HELP_OFFER_ACCEPTED` al ayudante elegido y `HELP_OFFER_NOT_SELECTED` al resto de candidatos.

Si falla cualquier paso, se deshace todo y el autor ve el motivo en la ficha de la petición. Al ofrecerse, dos envíos simultáneos del mismo usuario chocan con la restricción única y se muestran como «Ya te has ofrecido».

### 5.4. Interfaz

* **Marketplace (`/`):** pestañas *💡 Ofertas* y *🙋 Busco ayuda* (`?tab=requests`). Reutilizan los mismos filtros (texto, categoría, modalidad, universidad y centro RUCT). En las peticiones, la afiliación se aplica al autor. Al cambiar de pestaña o limpiar filtros, se conserva la pestaña activa.
* **Publicar:** el botón del `Navbar` pasa a ser *«+ Publicar»*. Tanto `/services/new` como `/help-requests/new` muestran el selector *«Ofrezco mi tiempo / Necesito ayuda»*, sin añadir menús nuevos.
* **Ficha de la petición (`/help-requests/[id]`):** el autor ve todas las ofertas, con la reputación de cada ayudante, y puede aceptar o cerrar. Los demás pueden ofrecerse o retirar su oferta. Las partes tienen un acceso directo al intercambio.
* **`/exchanges`:** nueva sección *«Tablón Busco ayuda»* con mis peticiones abiertas (y las ofertas por revisar) y las ofertas que he enviado. Los intercambios que proceden del tablón llevan la etiqueta *🙋 Busco ayuda*.
* **Contador del `Navbar`:** suma las ofertas pendientes de revisar en mis peticiones abiertas.
* **Perfil público (`/users/[id]`):** muestra las peticiones abiertas del usuario.

---

## 6. Bloque 3.4 — Dashboard de Impacto e Insignias Verificables

### 6.1. Insignias verificables (`src/lib/badges.ts`)

Las insignias **no se guardan en la base de datos**: se calculan en cada consulta a partir de los intercambios completados y de las reseñas. Por eso no se pueden conceder a mano, falsificar ni quedar desactualizadas, y cada una muestra las cifras que la justifican.

| Insignia | Regla | Qué premia |
| :--- | :--- | :--- |
| 🌟 Mentor Estrella | ≥ 5 intercambios completados como proveedor **y** valoración media ≥ 4,5 con ≥ 5 reseñas | Calidad mantenida |
| 🧩 Polivalente | Intercambios completados como proveedor en ≥ 3 categorías distintas | Variedad de habilidades |
| 📣 Embajador de Campus | Intercambios completados (en cualquier rol) con ≥ 3 personas distintas de la misma universidad | Comunidad local |

* La categoría de un intercambio es la de su servicio o la de su petición «Busco ayuda».
* Los umbrales están centralizados en `BADGE_THRESHOLDS`.
* **Perfil público (`/users/[id]`):** muestra solo las insignias conseguidas, con sus pruebas (por ejemplo, «6/5 intercambios como proveedor»).
* **Perfil propio (`/profile`):** muestra las tres insignias con barras de progreso hacia las que faltan.
* **Insignias junto a la reputación:**
  * En las tarjetas del marketplace (pestañas *Ofertas* y *Busco ayuda*), los emojis de las insignias conseguidas aparecen al lado de las estrellas del autor, y el nombre sale al pasar el ratón (`BadgeIcons`).
  * En la ficha de un servicio, en la ficha de una petición y en la lista de personas que se ofrecen, se muestran como etiquetas con el nombre; al pasar el ratón aparece la regla. En esa lista es donde más útiles son: ayudan al autor a elegir ayudante.
  * Para no hacer consultas N+1, `getBadgesForUsers()` calcula las insignias de todos los usuarios visibles con solo dos consultas, aplicando las mismas reglas (función pura `computeBadges`) que el perfil individual.
* **Explicación pública:** la sección `/impact#insignias` explica a cualquier visitante cómo se consigue cada insignia y por qué son verificables. Cada bloque de insignias de los perfiles enlaza a ella.

### 6.2. Dashboard de impacto (`/impact`, público)

Es una página **pública por diseño**: no requiere sesión y solo muestra cifras agregadas y anónimas (`src/lib/impact.ts`). Hay un enlace *📊 Impacto* en el `Navbar`, visible también para visitantes sin sesión.

* **Cifras principales:** horas intercambiadas, intercambios completados, personas activas frente a registradas, y peticiones de ayuda resueltas.
* **Masa de horas:** horas en circulación (`availableHours`) frente a horas retenidas en Escrow (`heldHours`).
* **Comprobación de conservación:** como las únicas horas que entran en el sistema son las del bono de bienvenida, siempre debe cumplirse *emitidas = en circulación + retenidas + Fondo Comunitario* (el fondo se añade en el Bloque 3.5). El panel lo comprueba en tiempo real y muestra ✅ o ⚠️. Es una prueba visible de que el libro de transacciones no crea ni pierde horas.
* **Horas por categoría** y **horas por mes** (últimos 6 meses). Un intercambio se asigna al mes en que se completó.
* **Ranking de universidades y centros RUCT:** horas de los intercambios completados en los que participa alguien de cada uno. Si las dos partes son de la misma universidad, el intercambio cuenta una sola vez. **Por privacidad**, solo aparecen las universidades o centros con al menos 3 personas activas (`MIN_ACTIVE_USERS_FOR_RANKING`), para que no se pueda deducir la actividad de una persona concreta.
* **Gráficos:** barras hechas con Tailwind, sin añadir ninguna librería. Cada barra lleva su valor escrito y un *tooltip*.
* **Escala:** a la escala del piloto, los intercambios completados se agregan en memoria. Con miles de registros convendría pasar estas agregaciones a SQL (`groupBy` o vistas materializadas).

### 6.3. Datos de demostración (`npm run seed:demo`)

`prisma/seed-demo.ts` puebla la base de datos para que el dashboard y los perfiles tengan actividad realista:

* **Solo inserta. No borra ni modifica ningún dato existente.** A diferencia de `prisma/seed.ts`, que vacía las tablas y **no debe ejecutarse** sobre la base de datos del proyecto.
* **Idempotente:** si ya existen usuarios con email `@demo.chronoshare.es`, termina sin hacer nada.
* **Atómico:** todo se inserta en una única transacción.
* **Contabilidad idéntica a la de la aplicación:** bono de bienvenida, retención, pago, cobro y devolución. Nunca deja saldos negativos y mantiene la conservación de horas.
* **Determinista:** usa una semilla fija, así que da siempre los mismos datos.
* **Contenido:** 16 usuarios de 4 universidades madrileñas del catálogo RUCT (2 centros por universidad), 22 servicios, unos 55 intercambios repartidos en ~5 meses (completados, aceptados, pendientes y cancelados), 86 reseñas y peticiones del tablón «Busco ayuda» con ofertas.
* **Acceso:** los usuarios demo no tienen cuenta en Supabase Auth, así que no pueden iniciar sesión. Se identifican por el dominio `@demo.chronoshare.es`.

---

## 7. Bloque 3.6 — RLS, Auditoría del Libro Mayor y Denuncias

Este bloque se adelanta al 3.5. Refuerza la seguridad y la moderación de lo que ya existe antes de añadir los talleres grupales.

### 7.1. Row Level Security en todas las tablas

* `prisma/sql/enable-rls.sql` activa RLS en todas las tablas del esquema `public` y retira a los roles de la API pública de Supabase (`anon`, `authenticated`) los privilegios residuales (`TRUNCATE`, `REFERENCES`, `TRIGGER`).
* La tabla `Notification` no se toca: ya tenía RLS y la política de lectura que usa la campana en tiempo real.
* El script es idempotente y no borra ni modifica datos. Hay que volver a ejecutarlo cuando se creen tablas nuevas:

```bash
npx prisma db execute --file prisma/sql/enable-rls.sql --schema prisma/schema.prisma
```

* **Por qué no afecta a la aplicación:** Prisma se conecta como `postgres`, propietario de las tablas y con `BYPASSRLS`. Como no se crean políticas para `anon` ni `authenticated`, la API REST de Supabase queda sin acceso a estas tablas. Es defensa en profundidad: aunque se filtrara la clave pública, no daría acceso a los datos.
* **Verificado:** las 13 tablas tienen RLS. Con la clave pública, `GET /rest/v1/User`, `Transaction` y `Report` responden `401`, y la aplicación sigue leyendo y escribiendo con normalidad.

### 7.2. Auditoría del libro mayor (`/admin/audit`)

* `src/lib/ledger-audit.ts` reconstruye el saldo de cada usuario a partir de sus asientos y lo compara con el saldo guardado:
  * *disponible = bono de bienvenida − retenciones + devoluciones + cobros*
  * *retenido = retenciones − devoluciones − pagos*
* Muestra solo los usuarios descuadrados, con la diferencia exacta, y además la comprobación global de conservación de horas. Ambas son necesarias: el total puede cuadrar aunque haya errores individuales que se compensen.
* **Solo lectura:** nunca corrige nada automáticamente; cualquier ajuste lo decide un administrador.
* **Hallazgo:** detecta un único descuadre, en el usuario de prueba `ana.garcia@uni.es`, creado por el antiguo `prisma/seed.ts` (−1 h disponible y +1 h retenida respecto a sus asientos). Se ha dejado intacto a propósito.

### 7.3. Denuncias de contenido

* **Modelo `Report`:** contenido denunciado (`serviceId` o `helpRequestId`), motivo (`INAPPROPRIATE`, `FRAUD`, `SPAM` u `OTHER`), detalle opcional, estado (`OPEN`, `DISMISSED` o `ACTION_TAKEN`) y nota del moderador. Una sola denuncia por persona y contenido, garantizado por `@@unique`.
* **Denunciar:** desde la ficha de un servicio o de una petición, con un formulario en ventana emergente (API `popover`, usable en móvil). No se puede denunciar el contenido propio. La denuncia es confidencial y se notifica a todos los administradores (`REPORT_CREATED`).
* **Consola `/admin/reports`:**
  * **Desestimar:** se avisa a quien denunció (`REPORT_RESOLVED`).
  * **Retirar contenido, sin borrar nunca nada:** el servicio pasa al nuevo estado `ServiceStatus.BLOCKED` y la petición a `CLOSED`. Todas las denuncias abiertas sobre ese contenido se cierran a la vez y se avisa al autor (`CONTENT_REMOVED`) y a todos los denunciantes.
  * Una petición con un intercambio en marcha no se puede retirar: ese caso se gestiona como disputa.
* **Concurrencia:** la primera escritura reclama la denuncia (`updateMany` condicionado a `OPEN`). Si dos administradores actúan a la vez, solo uno la resuelve y no se duplican las notificaciones.
* **`BLOCKED`:**
  * El autor no puede reactivar el servicio con el botón de pausar/reactivar. El cambio de estado está condicionado al estado leído, así que si moderación bloquea el servicio en el mismo instante, el bloqueo prevalece.
  * El servicio desaparece del marketplace, del perfil y del recuento de `/impact`.
  * La ficha muestra el aviso «Retirado por moderación».
  * De paso, la ficha ya no ofrece «Solicitar intercambio» en servicios pausados.
* **Navegación:** las tres consolas (*Disputas*, *Denuncias* y *Auditoría*) comparten pestañas (`AdminNav`), que en móvil se desplazan en horizontal. El enlace *Moderación* del `Navbar` suma disputas y denuncias abiertas.

---

## 8. Bloque 3.5 — Talleres Grupales y Fondo Comunitario

Un taller es una sesión 1-a-N: una persona enseña a varias a la vez, con fecha fija y plazas limitadas.

### 8.1. Regla económica: tope del ponente y Fondo Comunitario

Si el ponente cobrara la duración completa por cada asistente, un solo taller le daría muchas horas y la hora dejaría de valer lo mismo para todos. Por eso:

* Cada asistente paga siempre la duración del taller (*D*).
* El ponente cobra en total, como máximo, **2,5 × D** (la sesión más su preparación). Con *N* plazas reservadas, cada reserva reparte:
  * *ponente = min(D, 2,5 · D / N)*, redondeado **hacia abajo** a centésimas, para que el ponente nunca supere el tope;
  * *fondo = D − ponente*.
* Con 1 o 2 asistentes funciona como una clase normal. A partir de 3, una parte va al **Fondo Comunitario**.
* El fondo es una bolsa común de horas que no pertenece a nadie. Sus asientos son `Transaction` de tipo `COMMUNITY_RESERVE` **sin usuario** (`userId` pasa a ser opcional). **Por ahora solo acumula**; su uso se decidirá más adelante.
* La regla está en `src/lib/workshop-rules.ts` (funciones puras, usadas también en el cliente para la vista previa) y la constante `PROVIDER_CAP_MULTIPLIER = 2.5`.

**Ejemplo:** taller de 2 h con 10 plazas llenas. Los asistentes pagan 20 h: 5 h para el ponente y 15 h para el fondo.

### 8.2. Modelo de datos

* **`Workshop`:** título, descripción, categoría, modalidad, duración (0,5 h a 4 h), plazas (2 a 30), `bookedCount`, fecha (`scheduledAt`) y estado (`OPEN` o `CANCELLED`).
* **Cada reserva es un `Exchange`** con `workshopId`, creado directamente en `ACCEPTED` y con la fecha del taller. Así reutiliza el Escrow, el chat, las reseñas, las disputas y el historial. Un intercambio tiene exactamente un origen: servicio, petición «Busco ayuda» o taller.
* Nuevas notificaciones: `WORKSHOP_BOOKED` (al ponente) y `WORKSHOP_CANCELLED` (a los asistentes).
* RLS activado también en la nueva tabla (`enable-rls.sql`).

### 8.3. Flujo y concurrencia

* **Publicar (`/workshops/new`):** formulario con vista previa en vivo del reparto según la duración y las plazas elegidas. Publicar no cuesta horas. Se exige al menos 60 minutos de antelación.
* **Reservar (`bookWorkshop`):** en una única transacción:
  1. Ocupa una plaza con un `updateMany` condicionado (taller abierto, sin empezar y `bookedCount < maxParticipants`). Es la primera escritura y bloquea la fila: de varias reservas simultáneas por la última plaza, solo una la consigue.
  2. Comprueba que la persona no tenga ya plaza (después de ocupar la plaza, para que un doble clic se deshaga).
  3. Retiene la duración en Escrow con comprobación de saldo atómica.
  4. Crea la reserva, el asiento `ESCROW_HOLD` y avisa al ponente.
* **Cancelar una reserva:** solo el asistente y solo antes de que empiece el taller. Se devuelven las horas y se libera la plaza.
* **Cancelar el taller:** solo el ponente y antes de que empiece. Una transición condicionada `OPEN → CANCELLED` bloquea nuevas reservas; después se devuelven todas las reservas activas y se avisa a cada asistente, todo en una transacción.
* **Confirmar asistencia (`completeExchange`):** solo cuando el taller ha empezado. El asistente paga *D*; el ponente cobra su parte (`INCOME`) y el resto va al fondo (`COMMUNITY_RESERVE`). El reparto usa las plazas reservadas al empezar, que ya no pueden cambiar.
* La fecha de una reserva no se puede reprogramar: la fija el taller.

### 8.4. Explicación del Fondo Comunitario en la interfaz

El concepto de «fondo de horas» puede no ser evidente, así que se explica en todas las pantallas nuevas con el componente `CommunityFundExplainer`, en lenguaje sencillo y con una tabla de cifras reales del taller (1 asistente, 3 asistentes, reservas actuales y aforo completo):

* **Portada, pestaña «👥 Talleres»:** aviso breve con enlace a la explicación completa.
* **Formulario de alta:** frase con las cifras elegidas («si se llenan las 10 plazas…») y la tabla.
* **Ficha del taller:** reparto con las reservas actuales y tabla.
* **Sala del intercambio:** a quién van las horas al confirmar.
* **`/impact#fondo-comunitario`:** saldo público del fondo, talleres celebrados y próximos, y explicación general. La barra de masa de horas incluye el fondo.

### 8.5. Contabilidad y auditoría

* La conservación pasa a ser *emitidas = en circulación + retenidas + fondo*, tanto en `/impact` como en `/admin/audit`.
* La auditoría por usuario no cambia: los asientos del fondo no tienen usuario y solo cuentan en la comprobación global.

### 8.6. Datos de demostración (`npm run seed:demo-workshops`)

`prisma/seed-demo-workshops.ts` sigue las mismas reglas que `seed:demo`: solo inserta, es idempotente, es atómico y genera los mismos asientos que la aplicación. Admite `DRY_RUN=1` para calcularlo todo sin guardar nada. Necesita los usuarios demo de `npm run seed:demo`.

Crea 6 talleres con 25 reservas:

* 2 celebrados, con 13 asistencias confirmadas y reseñas al ponente. Generan 11,14 h en el fondo.
* 3 próximos: uno casi lleno, uno con 2 reservas y uno sin reservas.
* 1 cancelado por el ponente, con sus 2 reservas devueltas.

**Verificado tras insertarlo:** 112 h emitidas = 83,36 h en circulación + 17,5 h retenidas + 11,14 h en el fondo. La auditoría no muestra descuadres nuevos; sigue solo el de `ana.garcia@uni.es`. Una segunda ejecución no inserta nada.

---

## 9. Validación Técnica

* **Compilación y tipado estático:** `npm run build` sin errores (Next.js 16 + TypeScript estricto + Prisma Client). Lint sin avisos en los archivos modificados.
* **Sincronización del esquema:** `prisma migrate diff` entre la base de datos de Supabase y `schema.prisma` sin diferencias.
* **Pruebas funcionales en entorno local (`dev`):** verificados la recepción en tiempo real de notificaciones, el marcado como leídas, la programación de fecha con exportación a Google Calendar y `.ics`, la apertura de disputas con congelación del Escrow, las tres vías de resolución con comprobación de saldos e historial contable, el bloqueo de `/admin/disputes` a usuarios sin rol `ADMIN` y el endpoint del cron con y sin secreto.
* **Bloque 3.5:** `npm run build` sin errores. Revisadas en móvil (390 px) la pestaña de talleres, el formulario de alta, la ficha de un taller próximo y de uno celebrado, y `/impact#fondo-comunitario`. Conservación de horas comprobada con el fondo incluido.
