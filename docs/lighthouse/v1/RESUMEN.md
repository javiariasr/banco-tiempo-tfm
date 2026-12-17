# Lighthouse — v1

Generado con `npm run lighthouse` el 8/12/2026, 17:30:33 sobre http://localhost:3457 (build de producción).
Lighthouse 13.7.0, 3 pasada(s) por página y formato; se muestra la mediana por rendimiento (entre paréntesis, todas las pasadas).
Móvil: Moto G Power emulado con red 4G lenta y CPU ×4. Escritorio: preset `desktop`. Las páginas privadas se miden con la cuenta de evaluación.

| Página | Ruta | Formato | Rendimiento | Accesibilidad | Buenas prácticas | LCP | TBT | CLS |
| :--- | :--- | :--- | :---: | :---: | :---: | ---: | ---: | ---: |
| portada | `/` | Móvil | 94 (93, 94, 96) | 92 | 100 | 0,9 s | 286 ms | 0,000 |
| portada | `/` | Escritorio | 100 (100, 100, 100) | 92 | 100 | 0,3 s | 7 ms | 0,005 |
| login | `/login` | Móvil | 95 (95, 95, 97) | 94 | 100 | 0,8 s | 264 ms | 0,030 |
| login | `/login` | Escritorio | 100 (100, 100, 100) | 94 | 100 | 0,2 s | 9 ms | 0,004 |
| servicio | `/services/[id]` | Móvil | 90 (85, 90, 92) | 93 | 100 | 2,8 s | 280 ms | 0,000 |
| servicio | `/services/[id]` | Escritorio | 100 (100, 100, 100) | 93 | 100 | 0,7 s | 17 ms | 0,000 |
| perfil-publico | `/users/[id]` | Móvil | 77 (72, 77, 88) | 95 | 100 | 3,4 s | 600 ms | 0,000 |
| perfil-publico | `/users/[id]` | Escritorio | 100 (100, 100, 100) | 95 | 100 | 0,7 s | 41 ms | 0,004 |
| inicio-con-sesion | `/` | Móvil | 88 (83, 88, 97) | 92 | 100 | 0,9 s | 487 ms | 0,000 |
| inicio-con-sesion | `/` | Escritorio | 100 (100, 100, 100) | 92 | 100 | 0,3 s | 25 ms | 0,005 |
| intercambios | `/exchanges` | Móvil | 81 (72, 81, 88) | 96 | 100 | 2,9 s | 551 ms | 0,000 |
| intercambios | `/exchanges` | Escritorio | 100 (100, 100, 100) | 95 | 100 | 0,7 s | 19 ms | 0,000 |
| intercambio | `/exchanges/[id]` | Móvil | 77 (76, 77, 82) | 96 | 100 | 3,3 s | 595 ms | 0,000 |
| intercambio | `/exchanges/[id]` | Escritorio | 100 (100, 100, 100) | 96 | 100 | 0,7 s | 50 ms | 0,000 |
| mi-perfil | `/profile` | Móvil | 89 (80, 89, 93) | 85 | 100 | 0,9 s | 445 ms | 0,000 |
| mi-perfil | `/profile` | Escritorio | 100 (100, 100, 100) | 85 | 100 | 0,7 s | 28 ms | 0,003 |

## Auditorías de accesibilidad que fallan

| Página | Formato | Auditorías |
| :--- | :--- | :--- |
| portada | Móvil | `color-contrast`, `target-size` |
| portada | Escritorio | `color-contrast`, `target-size` |
| login | Móvil | `color-contrast`, `landmark-one-main` |
| login | Escritorio | `color-contrast`, `landmark-one-main` |
| servicio | Móvil | `color-contrast`, `heading-order` |
| servicio | Escritorio | `color-contrast`, `heading-order` |
| perfil-publico | Móvil | `color-contrast` |
| perfil-publico | Escritorio | `color-contrast` |
| inicio-con-sesion | Móvil | `color-contrast`, `target-size` |
| inicio-con-sesion | Escritorio | `color-contrast`, `target-size` |
| intercambios | Móvil | `color-contrast` |
| intercambios | Escritorio | `color-contrast` |
| intercambio | Móvil | `color-contrast` |
| intercambio | Escritorio | `color-contrast` |
| mi-perfil | Móvil | `color-contrast`, `label`, `select-name` |
| mi-perfil | Escritorio | `color-contrast`, `label`, `select-name` |
