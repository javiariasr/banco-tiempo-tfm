# Documentación Técnica — Hito 9: Pruebas Automáticas

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Ramas de trabajo:** `feat/hito9-base` → `feat/hito9-logica` → `feat/hito9-intercambios` → `feat/hito9-comunidad` → `feat/hito9-moderacion` → `feat/hito9-telegram` → `feat/hito9-cierre` (encadenadas)  
**Etiqueta de versión:** `v0.9.0-hito9` (en `dev`)  
**Estado:** ✅ Completado.

---

## 1. Resumen Ejecutivo

El Hito 9 añade pruebas automáticas a ChronoShare. Con un solo comando, `npm test`, se comprueba que la lógica delicada funciona, sobre todo la de las horas, que no se pueden crear, perder ni gastar dos veces. Sigue el plan [`PLAN_HITO_9.md`](./planificacion/PLAN_HITO_9.md).

Las pruebas usan su propia base de datos PostgreSQL 17 en Docker, que se crea al empezar y se borra al terminar. Nunca se conectan a Supabase ni envían nada a Telegram o a Gemini.

| Bloque | Contenido | Pruebas | Estado |
| :--- | :--- | :---: | :---: |
| **9.1** | Base: Vitest, base de datos en Docker, sesión simulada y comprobación del libro mayor | 12 | ✅ |
| **9.2** | Lógica sin base de datos: talleres, formularios, códigos, recomendaciones, insignias… | 83 | ✅ |
| **9.3** | Intercambios: solicitar, aceptar, rechazar, cancelar, pagar, valorar y cierre con QR | 34 | ✅ |
| **9.4** | Comunidad: «Busco ayuda», talleres, transferencias y propuestas de horario | 40 | ✅ |
| **9.5** | Moderación y cuenta: disputas, denuncias, borrado, exportación y Pasaporte | 24 | ✅ |
| **9.6** | Telegram: webhook, vinculación, avisos y botones | 26 | ✅ |
| **9.7** | Cierre: altas de cuenta, cobertura, GitHub Actions y documentación | 11 | ✅ |
| | **Total** | **230** | |

Las pruebas encontraron **tres fallos** en la aplicación, que se han corregido (apartado 5).

---

## 2. Decisiones del Proyecto

| Tema | Decisión |
| :--- | :--- |
| Base de datos de las pruebas | PostgreSQL 17 en Docker, no un segundo proyecto de Supabase. Es igual de real para las transacciones y no depende de la red ni de una cuenta externa. |
| Dónde se ejecutan | En el equipo con `npm test`, y en GitHub Actions al subir a `dev`. |
| Pruebas de navegador (Playwright) | No en este hito. Las pantallas ya se revisan con `check:mobile`, `audit:ux` y Lighthouse. |
| Qué se prueba | Las acciones de servidor reales, contra la base de datos, en lugar de copias de su lógica. Así la prueba falla si cambia el código de verdad. |
| Si una prueba encuentra un fallo | Primero la prueba que lo reproduce, después el arreglo, en el mismo bloque. |

---

## 3. Cómo funciona

### 3.1. Comandos

```bash
npm test               # todas las pruebas (menos de un minuto)
npm run test:watch     # modo vigilancia, mientras se programa
npm run test:coverage  # con informe de cobertura (coverage/index.html)
```

Solo hace falta tener Docker en marcha. No se configura nada más: se comprobó en una copia limpia del repositorio, sin `.env`.

### 3.2. Base de datos

`tests/global-setup.ts` crea el contenedor `chronoshare-test-db` (PostgreSQL 17, en `127.0.0.1:54329`, en memoria) y le aplica el esquema con `prisma db push`. Al terminar, lo borra.

Hay tres protecciones para no tocar nunca la base de datos real:

1. `assertTestDatabaseUrl` rechaza cualquier dirección que no sea la local de pruebas (host, puerto y nombre de la base).
2. Antes de la primera prueba se pregunta a PostgreSQL a qué base está conectado de verdad (`current_database()`).
3. Antes de cada prueba se vuelve a comprobar, y solo entonces se vacían las tablas.

Los archivos de pruebas se ejecutan de uno en uno porque comparten la base. Cada prueba empieza con la base vacía.

### 3.3. Lo que se simula

| Servicio | Cómo |
| :--- | :--- |
| Supabase Auth | `tests/helpers/session.ts`: `actAs(persona)` fija quién tiene la sesión. Cubre `getUser`, `signOut`, `signUp` y `signInWithPassword`, solo en memoria. |
| Telegram | Sin token, la aplicación ya funciona en modo simulado y escribe cada envío en la consola. `tests/helpers/telegram.ts` recoge esas líneas. Si hubiera un token real, las pruebas se detienen. |
| Gemini y la clave de administración de Supabase | Vacías. Una prueba comprueba que ningún valor de `.env` llega a las pruebas. |
| `after()`, `revalidatePath()` y `connection()` de Next.js | Se guardan o se ignoran, para poder llamar a las acciones fuera de una petición. |

### 3.4. La regla de oro del libro mayor

Las pruebas que mueven horas terminan con `expectLedgerBalanced()`. Usa la misma auditoría que la página `/admin/audit`:

- el saldo guardado de cada persona coincide con sus asientos;
- las horas emitidas son las que circulan, más las reservadas, más las del Fondo Comunitario.

### 3.5. Dobles pulsaciones y peticiones a la vez

Las pruebas de simultaneidad lanzan varias acciones a la vez contra PostgreSQL, cada una en su conexión y transacción, y repiten la prueba varias veces. Cubren:

- dos «Aceptar» y tres «Confirmar y pagar»;
- pagar y cancelar a la vez;
- dos solicitudes con saldo para una sola;
- el QR y el botón de pagar a la vez;
- elegir dos ofertas a la vez;
- ocho reservas por tres plazas;
- cuatro transferencias que superan el límite diario;
- dos huecos de horario a la vez;
- resolver una disputa dos veces;
- dos altas con Google;
- las pulsaciones dobles en Telegram.

Para comprobar que estas pruebas sirven, se quitaron de la aplicación, una a una, siete protecciones:

- el cambio de estado condicionado de los intercambios;
- la comprobación del saldo al solicitar;
- el bloqueo de las transferencias;
- el bloqueo de las propuestas de horario;
- la reserva única por persona en los talleres;
- la reclamación de la disputa;
- la cabecera secreta del webhook.

En todos los casos, alguna prueba falló. Después se restauró el código.

---

## 4. Qué se prueba

| Área | Casos principales |
| :--- | :--- |
| Talleres y Fondo Comunitario | Reparto en todas las combinaciones permitidas (0,5 a 4 h y 1 a 30 reservas): el ponente nunca supera el tope y no se pierden horas. Con 4 asistentes de 1 h, 2,48 h al ponente y 1,52 h al fondo. Sin sobreventa de plazas. |
| Intercambios | Reserva de horas al solicitar, saldo insuficiente, permisos de cada acción, devolución de las horas una sola vez, pago, valoraciones y su media. |
| Cierre con QR | Solo se guardan hashes; cinco intentos; caducidad a los 15 minutos; un código nuevo anula el anterior; el enlace es de un solo uso. |
| «Busco ayuda» | Ofertas, retirada, elección con reserva de horas, avisos a todos los candidatos y reapertura si se cancela. |
| Transferencias | Primera actividad obligatoria, límite de 3 h en 24 h, saldo, cuentas borradas y asientos espejo. |
| Propuestas de horario | Proponer, elegir, rechazar, sustituir y fijar a mano. |
| Disputas | Congelan las horas; reembolso, liberación y reparto 50/50 sin perder centésimas; solo moderación. |
| Denuncias | Una por persona y contenido; retirar bloquea sin borrar y cierra todas las denuncias del contenido. |
| Cuenta | Alta con correo o con Google y su bono, inicio de sesión solo hacia rutas internas, borrado con anonimización y libro mayor intacto, exportación de datos y Pasaporte de Competencias con su PDF. |
| Telegram | Cabecera secreta del webhook, vinculación de un solo uso, `/stop`, horas de silencio en hora de Madrid, botones y permisos. |
| Lógica sin base de datos | Formatos, formularios, códigos sin caracteres confusos, palabras clave, cadenas de tres personas, recomendaciones, insignias, calendario `.ics` y pasos del intercambio. |

---

## 5. Fallos encontrados y corregidos

| Fallo | Arreglo | Commit |
| :--- | :--- | :--- |
| El servidor dejaba pagar un intercambio todavía **pendiente**, aunque la pantalla solo ofrece el botón cuando está aceptado. | Pagar exige ahora que esté aceptado, tanto al leerlo como en el cambio de estado condicionado. Las reservas de taller y los intercambios del tablón nacen aceptados, así que no les afecta. | `38987ac` |
| Al **borrar una cuenta**, en los avisos de otras personas quedaba lo que había escrito. En «te ha transferido horas» seguían su nombre y el motivo, porque ese aviso enlaza a su perfil y ese enlace no se revisaba. En «nuevo mensaje» seguía el principio del mensaje, aunque el mensaje en sí sí se borraba. | Se revisan también los avisos que enlazan a su perfil. El texto de «nuevo mensaje» y los motivos de sus transferencias se sustituyen por el texto de borrado. En la base de datos real había 3 cuentas borradas y ninguna había dejado avisos de este tipo, así que no hubo que limpiar nada. | `ffe1bca` |
| El nombre del bot real de Telegram **llegaba a las pruebas**: Prisma carga `.env` al conectar, aunque solo rellena las variables vacías. Las claves no llegaban porque ya se fijaban a valores de prueba. | `vitest.config.mts` fija todas las variables de `.env`, y una prueba lo vigila. Si falla, solo dice el nombre de la variable, nunca su valor. | `c0e06eb` |

---

## 6. Cobertura

Se mide sobre la lógica de servidor: `src/lib`, las acciones y las rutas de API. Se cuentan también los archivos que ninguna prueba carga. Las páginas y los componentes no se miden aquí.

| Medida | Resultado |
| :--- | :---: |
| Líneas | 75 % |
| Instrucciones | 73 % |
| Funciones | 69 % |
| Ramas | 66 % |

En las partes que mueven horas, la cobertura de líneas es mucho mayor:

| Archivo | Líneas |
| :--- | :---: |
| `exchange-settlement.ts`, `exchange-actions.ts`, `exchange-state.ts`, `ledger-audit.ts`, `workshop-rules.ts`, `checkin-actions.ts` | 100 % |
| `account-deletion.ts` | 96 % |
| Talleres (`workshops/actions.ts`) | 94 % |
| Alta (`login/actions.ts`, `bienvenida/actions.ts`) | 92–93 % |
| Disputas (`admin/disputes/actions.ts`) | 92 % |
| «Busco ayuda» (`help-requests/actions.ts`) | 90 % |
| Transferencias (`peer-transfer.ts`) | 89 % |

**Sin pruebas todavía:** los dos procesos programados (recordatorio de 72 h y resumen semanal de Telegram), el asistente de IA con Gemini, la edición del perfil y de los servicios, el alta de servicios y talleres desde su formulario, «Disponible hoy», la exportación a calendario, los datos de la página de impacto y la carga de datos de las recomendaciones. Ninguno mueve horas.

---

## 7. GitHub Actions

[`.github/workflows/pruebas.yml`](../.github/workflows/pruebas.yml) se ejecuta al subir a `dev` y en las peticiones de cambio hacia `dev`. Hace, por este orden:

1. instalar las dependencias;
2. generar el cliente de Prisma y los tipos de las rutas de Next;
3. comprobar los tipos;
4. pasar el lint;
5. ejecutar las pruebas con cobertura;
6. guardar el informe de cobertura durante 14 días.

No usa ningún secreto: la base de datos la crean las propias pruebas con el Docker del ejecutor de GitHub.

En una copia limpia sin `.env` faltaba el tipo `LayoutProps`, que Next genera durante el build. Por eso el flujo ejecuta antes `next typegen`.

---

## 8. Validación técnica

Comprobaciones del 16 de diciembre de 2026.

| Criterio del plan | Resultado |
| :--- | :--- |
| `npm test` funciona con Docker y sin configurar nada, y deja el equipo como estaba | ✅ 230 pruebas en una copia limpia sin `.env`; el contenedor se borra al terminar |
| Toda operación que mueve horas tiene prueba de éxito, de error y del libro mayor | ✅ Solicitar, aceptar oferta, reservar taller, cancelar, pagar, cerrar con QR, transferir, resolver disputas y alta de cuenta |
| Cada protección contra dobles pulsaciones tiene su prueba de simultaneidad | ✅ Y se comprobó que fallan si se quita la protección |
| Nunca se conecta a Supabase ni envía nada a Telegram o a Gemini | ✅ Tres protecciones de la base de datos, modo simulado de Telegram y claves vacías vigiladas por una prueba |
| `lint` y `build` limpios; la aplicación se comporta igual, salvo los fallos arreglados | ✅ |

---

## 9. Pendiente

1. Pruebas de lo que aún no tiene (apartado 6), sobre todo los dos procesos programados.
2. Observación sin cambiar: si moderación resuelve a favor del ponente la disputa de una plaza de taller, el ponente cobra la duración entera de esa plaza, sin el reparto con el Fondo Comunitario. Es un caso raro y la diferencia es pequeña. Se revisará en el hito de seguridad. *Resuelto en el Hito 11 ([`HITO11.md`](./HITO11.md#6-disputa-de-una-plaza-de-taller-116)).*
3. `npm audit` señala 4 vulnerabilidades altas en dependencias de la herramienta de Prisma. Arreglarlas exige pasar a Prisma 7, que es un cambio mayor; queda para el hito de seguridad. *Resuelto en el Hito 11 sin pasar a Prisma 7 ([`HITO11.md`](./HITO11.md#7-dependencias-117)).*
4. Comprobar a mano las acciones con el bot real de Telegram (del [Hito 7](./HITO7.md#8-pendiente)).
