# ChronoShare ⏳ — Banco de Tiempo Universitario

**ChronoShare** es una plataforma web de intercambio colaborativo de conocimientos, habilidades y ayuda entre estudiantes universitarios, donde la única moneda de cambio es el **tiempo** (`1 hora prestada = 1 hora recibida`).

Desarrollado como Trabajo Fin de Máster (TFM) con **Next.js (App Router)**, **TypeScript**, **Prisma ORM**, **PostgreSQL (Supabase)** y **Tailwind CSS**.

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
* **Row Level Security:** RLS activado en todas las tablas; la API pública de Supabase no tiene acceso a los datos (`prisma/sql/enable-rls.sql`).
* **Control de concurrencia:** Las operaciones con horas usan transiciones de estado condicionadas (*compare-and-set*) que impiden dobles pagos o saldos negativos ante peticiones simultáneas.

### Hito 4 — Revisión Móvil Completa
* **Navegación móvil:** Por debajo de 1024 px, menú ☰ con la cuenta, la moderación y el cierre de sesión (API nativa `popover`) y barra inferior fija con Inicio, Intercambios, Publicar, Impacto y Perfil, que respeta la zona segura del iPhone.
* **Uso con el dedo:** Zonas táctiles de 44 px (utilidades `tap` y `tap-area`), letra de 16 px en las casillas para evitar el zoom de iOS, autocompletado en el acceso, teclado de búsqueda y teclado decimal.
* **Revisión página a página** a 320, 360, 390 y 768 px, incluidas las pantallas con sesión y la consola de administración, y nada que dependa solo del *hover*.
* **Comprobación automática (`npm run check:mobile`):** Recorre la app en Chrome headless a varios anchos y detecta desbordamientos, casillas que provocan zoom y zonas táctiles pequeñas.
* **Datos demo del administrador (`npm run seed:demo-admin`):** Actividad aditiva para la cuenta de evaluación (chat, solicitud recibida, reseña, reserva de taller y una disputa que resolver).

---

## 🗺️ Hoja de Ruta (hitos futuros)

* **Tests de toda la aplicación:** cobertura automatizada de la lógica crítica (Escrow, concurrencia, disputas, conservación de horas e insignias) sin dejar datos en la base de datos.
* **Revisión de seguridad en profundidad:** uno de los últimos hitos, antes de la versión final.
* **Despliegue:** solo cuando se decida que es la versión final del TFM.

---

## 🛠️ Stack Tecnológico

* **Frontend & Fullstack Framework:** Next.js 16 (App Router, Server Components, Server Actions) + React 19 + TypeScript
* **Estilos:** Tailwind CSS
* **Base de Datos y ORM:** PostgreSQL + Prisma ORM
* **Autenticación:** Supabase Auth (Email/Password + Google OAuth 2.0 con PKCE)
* **Tiempo real:** Supabase Realtime (notificaciones in-app)

---

## 📁 Estructura del Proyecto

```text
├── docs/
│   ├── HITO2.md                  # Memoria técnica detallada del Hito 2
│   ├── HITO3.md                  # Memoria técnica del Hito 3
│   ├── HITO4.md                  # Memoria técnica del Hito 4 (revisión móvil)
│   └── img/hito4/                # Capturas de antes y después en móvil
├── prisma/
│   ├── schema.prisma             # Esquema relacional (User, University, CampusCenter, Service, Exchange, Transaction, Review, Notification, Dispute, HelpRequest, HelpOffer, Report, Workshop)
│   ├── seed-ruct.ts              # Script de carga del catálogo oficial RUCT
│   ├── seed-demo.ts              # Datos de demostración solo aditivos (npm run seed:demo)
│   ├── seed-demo-workshops.ts    # Talleres de demostración solo aditivos (npm run seed:demo-workshops)
│   ├── seed-demo-admin.ts        # Actividad demo de la cuenta de evaluación, solo aditiva (npm run seed:demo-admin)
│   └── sql/enable-rls.sql        # Activación idempotente de Row Level Security
├── scripts/
│   └── check-mobile.mjs          # Comprobación automática de la interfaz en móvil (npm run check:mobile)
└── src/
    ├── app/
    │   ├── admin/                # Consola ADMIN: disputas, denuncias (reports) y auditoría del libro mayor (audit)
    │   ├── api/cron/             # Recordatorio de solicitudes pendientes > 72 h (protegido con CRON_SECRET)
    │   ├── api/exchanges/        # Exportación de la sesión a calendario (.ics)
    │   ├── api/notifications/    # Estado de notificaciones del usuario (fallback de tiempo real)
    │   ├── api/universities/     # Endpoints REST para selectores en cascada de centros RUCT
    │   ├── auth/callback/        # Gestión de callback OAuth y provisión de nuevos usuarios
    │   ├── impact/               # Dashboard público de impacto y explicación de las insignias
    │   ├── help-requests/        # Tablón «Busco ayuda»: alta, ficha, ofertas y aceptación atómica
    │   ├── exchanges/            # Gestión de intercambios, estados, mensajería y reseñas
    │   ├── login/                # Acceso y registro (Email + Google OAuth)
    │   ├── notifications/        # Server Actions para marcar notificaciones como leídas
    │   ├── profile/              # Perfil editable del usuario e historial de transacciones
    │   ├── services/             # Alta, detalle, edición (/edit) y acciones transaccionales
    │   ├── users/[id]/           # Perfil público de miembros de la comunidad
    │   ├── workshops/            # Talleres grupales: alta, ficha, reservas y cancelación
    │   └── page.tsx              # Marketplace principal (Ofertas / Busco ayuda / Talleres) con filtros avanzados
    ├── components/               # Navbar (menú ☰), MobileTabBar, NotificationBell, MarketplaceFilters, ReputationSummary
    ├── lib/                      # Prisma, notificaciones, calendario, control de admin, transiciones de estado y recordatorios
    └── utils/supabase/           # Clientes SSR y navegador de Supabase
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
   Crea un archivo `.env` en la raíz con las credenciales de Supabase y PostgreSQL:
   ```env
   DATABASE_URL="postgresql://..."
   DIRECT_URL="postgresql://..."
   NEXT_PUBLIC_SUPABASE_URL="https://..."
   NEXT_PUBLIC_SUPABASE_ANON_KEY="..."
   CRON_SECRET="..."   # Secreto del endpoint /api/cron/remind-pending-exchanges
   ```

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

6. **Comprobación móvil automática** (con la aplicación arrancada):
   ```bash
   npm run check:mobile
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