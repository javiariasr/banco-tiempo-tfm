# Documentación Técnica — Hito 2: Identidad Universitaria, Autenticación Federada y Trazabilidad

**Proyecto:** ChronoShare — Plataforma Web de Banco de Tiempo Universitario  
**Rama de integración:** `dev`  
**Etiqueta de versión:** `v0.2.0-hito2`  
**Estado:** Completado y validado en entorno de desarrollo (`dev`)

---

## 1. Resumen Ejecutivo

El **Hito 2** consolida la dimensión comunitaria, la seguridad de acceso y la auditabilidad económica de **ChronoShare**. Tras establecer en el Hito 1 el núcleo transaccional de intercambio de horas bajo custodia (*Escrow*) y el sistema de reputación bidireccional, esta segunda iteración ancla la plataforma al ecosistema universitario español oficial (RUCT), simplifica la incorporación de estudiantes mediante OAuth 2.0 con Google y completa el ciclo de vida de usuarios y servicios.

---

## 2. Objetivos Alcanzados

1. **Afiliación universitaria oficial normalizada (RUCT):** Integración del catálogo oficial de universidades y centros docentes españoles en el esquema relacional PostgreSQL.
2. **Autenticación federada y *onboarding* guiado:** Incorporación de inicio de sesión y registro en un clic con Google OAuth mediante Supabase Auth, con provisión automática de monedero inicial (`+5.0 h`).
3. **Auditabilidad contable del banco de tiempo:** Visualización transparente en el perfil del usuario de cada movimiento registrado en el libro mayor (`Transaction`).
4. **Descubrimiento contextual en el Marketplace:** Filtrado combinado por categoría, modalidad, búsqueda textual, universidad y centro/campus, con accesos rápidos personalizados (*Mi universidad* y *Mi campus*).
5. **Identidad pública verificable y confianza entre pares:** Implementación de perfiles públicos (`/users/[id]`) con afiliación académica, catálogo activo y reseñas verificadas.
6. **Ciclo CRUD completo de servicios y seguimiento activo:** Capacidad de editar servicios propios (`/services/[id]/edit`) e indicador dinámico de tareas pendientes en la barra de navegación (`Navbar`).

---

## 3. Arquitectura y Modelo de Datos Ampliado

### 3.1. Entidades Académicas (RUCT)

Se incorporaron dos nuevas entidades maestras en `prisma/schema.prisma` vinculadas mediante claves foráneas opcionales (`onDelete: SetNull`) al modelo `User`:

* **`University`:** Almacena código oficial RUCT (`code`), denominación completa (`name`) y acrónimo (`acronym`). Contiene **100 universidades** del sistema universitario español.
* **`CampusCenter`:** Almacena código de centro (`code`), nombre de facultad/escuela (`name`), tipología (`centerType`), municipio (`municipality`), provincia (`province`) y referencia a `University`. Contiene **2.130 centros** indexados por universidad y nombre.
* **Compatibilidad retrospectiva:** Se conserva el campo `universityOrArea` en `User` para perfiles con afiliación libre o anterior a la normalización.

### 3.2. Libro Mayor de Tiempo (`Transaction`)

Cada alteración del saldo disponible (`availableHours`) o retenido (`heldHours`) queda respaldada por un asiento inmutable en `Transaction`, clasificado mediante el enumerado `TransactionType`:

| Tipo (`TransactionType`) | Significado Contable | Impacto en Saldo |
| :--- | :--- | :--- |
| `WELCOME_BONUS` | Asignación inicial al crear cuenta en ChronoShare | `+5.0 h` disponibles |
| `ESCROW_HOLD` | Retención cautelar al solicitar un intercambio | Pasa de disponible a retenido |
| `ESCROW_RELEASE` | Liberación o devolución de garantía al resolver/cancelar | Ajusta saldo retenido/disponible |
| `INCOME` | Cobro acreditado al proveedor tras completar el servicio | Incrementa `availableHours` |
| `EXPENSE` | Cargo consolidado al solicitante tras completar el servicio | Consolida gasto de horas |

---

## 4. Desglose Funcional Implementado

### 4.1. Autenticación con Google OAuth y Provisión Automática
* **Flujo PKCE:** El botón *Continuar con Google* en `/login` inicia el flujo OAuth contra Supabase Auth redirigiendo a `/auth/callback`.
* **Sincronización Auth ↔ Prisma:** En el *callback*, si el usuario accede por primera vez, se ejecuta una transacción atómica en Prisma que crea su registro en `User` con `5.0` horas iniciales y registra su asiento `WELCOME_BONUS`, redirigiéndolo a `/profile?welcome=1` para seleccionar su universidad y campus.

### 4.2. Perfil Editable y Selectores en Cascada (`/profile`)
* **Formulario de perfil (`ProfileForm.tsx`):** Permite actualizar nombre, biografía, universidad y centro/campus.
* **Carga dinámica (`GET /api/universities/[id]/centers`):** Al seleccionar una universidad, se consultan de forma asíncrona sus centros asociados ordenados alfabéticamente.
* **Historial de movimientos (`TransactionHistory.tsx`):** Renderiza cronológicamente todos los asientos contables del usuario con distintivos semánticos por tipo de operación, fecha localizada y variación neta en horas.

### 4.3. Marketplace con Filtrado Jerárquico (`/`)
* **Filtros combinables (`MarketplaceFilters.tsx`):** Sincronización mediante parámetros de URL (`q`, `category`, `modality`, `universityId`, `campusCenterId`) utilizando transiciones no bloqueantes de React (`useTransition`).
* **Accesos rápidos contextuales:** Si el usuario autenticado tiene configurada su afiliación académica, dispone de botones de filtrado instantáneo para **«🎓 Mi universidad»** y **«📍 Mi campus»**.

### 4.4. Perfil Público de Usuario (`/users/[id]`)
* Muestra la tarjeta de identidad universitaria del miembro (nombre, fecha de registro, valoración media `ratingAvg`, universidad y centro RUCT), su biografía, el listado de sus servicios en estado `ACTIVE` y el historial completo de reseñas verificadas recibidas (`reviewsReceived`) con enlace al servicio intercambiado.
* Enlazado directamente desde las tarjetas del Marketplace, la ficha de detalle de cada servicio y los autores de reseñas.

### 4.5. Edición de Servicios Propios (`/services/[id]/edit`)
* **Control de acceso en servidor:** Verifica en `Server Component` y en la `Server Action` (`updateService`) que `service.providerId === user.id` antes de mostrar el formulario o persistir cambios.
* **Validación estricta:** Valida longitud de título (5–100 caracteres), descripción (15–1500 caracteres), categoría permitida, modalidad (`ONLINE` / `IN_PERSON`) y coste en horas (entre `0.5` y `10.0` horas redondeado a tramos de media hora).

### 4.6. Indicador de Actividad Pendiente (`Navbar.tsx`)
* Consulta en paralelo junto al perfil del usuario el número total de intercambios que requieren su atención:
  1. Solicitudes entrantes en estado `PENDING` pendientes de aceptar o rechazar.
  2. Intercambios activos en estado `ACCEPTED` en curso.
  3. Intercambios en estado `COMPLETED` donde el usuario aún no ha emitido su valoración (`Review`).
* Muestra un distintivo numérico (`badge`) junto al enlace **«Mis intercambios»** cuando el contador es mayor que cero.

---

## 5. Validación Técnica

* **Compilación y tipado estático:** Validado mediante `npm run build` (Next.js App Router + TypeScript estricto + Prisma Client) sin errores ni advertencias de tipos.
* **Integridad referencial:** Probadas las restricciones de clave foránea entre `User`, `University`, `CampusCenter`, `Service`, `Exchange`, `Transaction` y `Review`.
* **Pruebas funcionales en entorno local (`dev`):** Verificados los flujos de inicio de sesión con Google, actualización de afiliación académica, filtrado en cascada en el Marketplace, consulta de perfiles públicos, edición de servicios propios y actualización en tiempo real del contador en `Navbar`.