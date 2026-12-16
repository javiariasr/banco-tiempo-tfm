# Plan del Hito 9 — Pruebas automáticas

**Estado:** ✅ Completado el 16 de diciembre de 2026 (aprobado ese mismo día, con las recomendaciones de las tres decisiones). Resultado en [`HITO9.md`](../HITO9.md).  
**Rama base:** `dev` (tras `v0.8.0-hito8`). `main` no se toca.

## 1. Objetivo

Comprobar automáticamente, con un solo comando, que la lógica delicada de ChronoShare funciona: sobre todo las horas, que no se pueden crear, perder ni gastar dos veces. Así, los cambios de los próximos hitos (correos, seguridad, despliegue) se podrán hacer sin miedo a romper lo anterior.

**No cambia:** el comportamiento de la aplicación. Si una prueba descubre un fallo, se arregla en ese mismo bloque y se explica en la memoria del hito.

## 2. Punto de partida

- No hay ninguna prueba automática. Las comprobaciones actuales (`check:mobile`, `audit:ux`, `lighthouse`) miran la interfaz, no la lógica.
- La lógica de las horas está repartida: una parte en `src/lib/` (liquidar un intercambio, transferencias, propuestas de horario, borrado de la cuenta) y otra dentro de las acciones de servidor (solicitar un servicio, aceptar una oferta de ayuda, reservar un taller, resolver una disputa).
- Hay transacciones con bloqueo de filas (`FOR UPDATE`) y transiciones condicionadas para evitar los dobles pagos. Solo se pueden probar de verdad con PostgreSQL real, no con una base simulada.
- La base de datos es la de Supabase, con datos de demostración que no se pueden borrar.

## 3. Cómo se probará

**Base de datos propia para las pruebas.** Un PostgreSQL 17 en Docker que se crea al empezar y se destruye al terminar. Se le aplica el mismo esquema (`prisma db push`) y cada prueba crea solo los datos que necesita.

**Protección:** el comando se niega a ejecutarse si la dirección de la base de datos no es la local de pruebas. Así es imposible tocar Supabase por error.

**Herramienta:** Vitest, el ejecutor de pruebas habitual en proyectos TypeScript.

**Qué se simula:**

- La sesión de Supabase: cada prueba dice qué persona está conectada.
- Las funciones de Next.js que solo existen dentro del servidor (`redirect`, `revalidatePath`, `after`).
- Telegram (ya tiene modo simulado) y Gemini (no se llama nunca).

**Una comprobación común:** después de cada prueba que mueve horas, la auditoría del libro mayor (`auditLedger`) tiene que dar **0 descuadres**, y la masa de horas tiene que cuadrar. Es la misma regla de la consola `/admin/audit`, aplicada a cada caso.

**Concurrencia:** las pulsaciones simultáneas se prueban lanzando la misma acción varias veces a la vez. Por ejemplo: dos personas reservan la última plaza de un taller, o se acepta dos veces la misma solicitud.

## 4. Decisiones que hay que tomar

| # | Pregunta | Recomendación |
| :---: | :--- | :--- |
| 1 | **Dónde se prueban los datos:** PostgreSQL local en Docker o un segundo proyecto de Supabase. | **Docker.** Gratis, rápido, sin datos reales y sin claves. |
| 2 | **Ejecutar las pruebas en GitHub** (GitHub Actions) cada vez que se sube `dev`. | **Sí.** No necesita secretos: usa su propio PostgreSQL. Un aviso en rojo en GitHub muestra si algo se ha roto. |
| 3 | **Pruebas de navegador** (pulsar botones en un Chrome automático, con Playwright). | **No en este hito.** La interfaz ya la vigilan `check:mobile` y `audit:ux`. Se puede añadir más adelante un recorrido corto. |

## 5. Bloques de trabajo

Ramas `feat/hito9-…` encadenadas; se fusionan en `dev` al cerrar el hito. Cada bloque se enseña con los resultados antes de pasar al siguiente.

| Bloque | Contenido |
| :--- | :--- |
| **9.1 Base** | Vitest, PostgreSQL de pruebas en Docker, `npm test`, la protección, funciones para crear datos de prueba y la comprobación del libro mayor. |
| **9.2 Lógica pura** | Lo que no usa la base de datos: reparto de los talleres y Fondo Comunitario, recomendaciones y cadenas, códigos del QR y de los certificados, validación de formularios, formato de horas e insignias. |
| **9.3 Intercambios** | Solicitar, aceptar, rechazar, cancelar y completar; saldo insuficiente; cierre con QR; doble aceptación y doble pago simultáneos. |
| **9.4 Comunidad** | Peticiones de ayuda (ofrecerse, aceptar una oferta), talleres (reservar sin sobreventa, cancelar, reparto al Fondo), transferencias entre compañeros (límites de 3 h al día) y propuestas de horario. |
| **9.5 Moderación y cuenta** | Las tres resoluciones de una disputa, retirar contenido denunciado, borrar la cuenta sin descuadrar el libro mayor, exportar los datos y Pasaporte de Competencias. |
| **9.6 Telegram** | Webhook con y sin la cabecera secreta, botones Aceptar y Rechazar, doble pulsación, vinculación y `/stop`, horas de silencio. |
| **9.7 Cierre** | Informe de cobertura, GitHub Actions (si se aprueba), `docs/HITO9.md`, README y etiqueta `v0.9.0-hito9`. |

## 6. Criterios de aceptación

- `npm test` funciona en un equipo con Docker sin configurar nada más, y deja el equipo como estaba.
- Todas las operaciones que mueven horas tienen al menos una prueba de éxito, una de error y la comprobación del libro mayor.
- Cada protección contra dobles pulsaciones tiene su prueba de concurrencia.
- Las pruebas no se conectan nunca a Supabase ni envían nada a Telegram o a Gemini.
- `lint` y `build` siguen limpios, y la aplicación se comporta igual que antes (salvo los fallos que se arreglen, que quedarán documentados).

## 7. Riesgos

- **Acciones difíciles de probar:** algunas mezclan la sesión, la lógica y la redirección. Si simular la sesión no basta, se sacará la lógica a `src/lib/`, sin cambiar lo que hace.
- **Fallos reales:** es probable que aparezca alguno. Se arreglará y se documentará, y por eso el hito puede alargarse.
- **Diferencias con Supabase:** la seguridad a nivel de fila (RLS) y la autenticación de Supabase no se prueban aquí. Quedan para la revisión de seguridad.
