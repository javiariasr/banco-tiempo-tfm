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

---

## 🛠️ Stack Tecnológico

* **Frontend & Fullstack Framework:** Next.js 16 (App Router, Server Components, Server Actions) + React 19 + TypeScript
* **Estilos:** Tailwind CSS
* **Base de Datos y ORM:** PostgreSQL + Prisma ORM
* **Autenticación:** Supabase Auth (Email/Password + Google OAuth 2.0 con PKCE)

---

## 📁 Estructura del Proyecto

```text
├── docs/
│   └── HITO2.md                  # Memoria técnica detallada del Hito 2
├── prisma/
│   ├── schema.prisma             # Esquema relacional (User, University, CampusCenter, Service, Exchange, Transaction, Review)
│   └── seed-ruct.ts              # Script de carga del catálogo oficial RUCT
└── src/
    ├── app/
    │   ├── api/universities/     # Endpoints REST para selectores en cascada de centros RUCT
    │   ├── auth/callback/        # Gestión de callback OAuth y provisión de nuevos usuarios
    │   ├── exchanges/            # Gestión de intercambios, estados, mensajería y reseñas
    │   ├── login/                # Acceso y registro (Email + Google OAuth)
    │   ├── profile/              # Perfil editable del usuario e historial de transacciones
    │   ├── services/             # Alta, detalle, edición (/edit) y acciones transaccionales
    │   ├── users/[id]/           # Perfil público de miembros de la comunidad
    │   └── page.tsx              # Marketplace principal con filtros avanzados
    ├── components/               # Navbar con badge de actividad, MarketplaceFilters, ReputationSummary
    ├── lib/                      # Cliente singleton de Prisma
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

---

## 📄 Documentación Adicional

* [Detalle técnico del Hito 2 (`docs/HITO2.md`)](./docs/HITO2.md)