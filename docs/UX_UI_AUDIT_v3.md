# Auditoría UX/UI y de Accesibilidad — ChronoShare (versión 3)

> **Versión 3 (tras el rediseño del Hito 8).** Repite las mediciones de la [v2](./UX_UI_AUDIT_v2.md) con los mismos scripts y revisa los hallazgos que quedaban abiertos. La [v1](./UX_UI_AUDIT.md) y la v2 no se modifican (solo se quitó de sus informes de Lighthouse la cookie de sesión de la cuenta de evaluación).

**Fecha:** 14 de diciembre de 2026  
**Versión auditada:** rama `feat/hito8-resto` (bloques 8.1 a 8.6), con el **build de producción** en `http://localhost:3457`

---

## 1. Método

Igual que en la v2: `npm run audit:ux` (24 vistas en 390 × 844 y 1440 × 900), `npm run lighthouse` (8 páginas, móvil y escritorio) y `npm run check:mobile` (320, 360, 390 y 768 px). Solo lectura.

Tres diferencias:

- **Lighthouse se midió con 5 pasadas** en lugar de 3 (apartado 3).
- Entre la v2 y la v3 están también los hitos 6 y 7: la comparación no mide solo el rediseño.
- La inspección manual se hizo pantalla a pantalla durante cada bloque, no con un inventario nuevo de hallazgos. Por eso la v3 **no da una puntuación global** como la v1 y la v2.

---

## 2. Accesibilidad

| Comprobación (48 vistas) | v1 | v2 | v3 |
| :--- | ---: | ---: | ---: |
| Textos por debajo del contraste AA | 187 | 0 | **0** |
| Controles de formulario sin etiqueta asociada | 40 | 0 | **0** |
| Textos de menos de 12 px | 197 | 15 | **0** |
| Controles sin nombre accesible / sin foco visible | 0 / 0 | 0 / 0 | **0 / 0** |
| Vistas sin una única `H1` | 6 | 0 | **0** |

Fuera de esas 24 vistas se midieron también contraste y saltos de página en impacto, textos legales, verificación, 404, los tres formularios de publicación y la consola de administración: **0 fallos**.

`check:mobile`: 108 comprobaciones sin errores y 6 avisos de zona táctil pequeña (7 en el Hito 7). Son botones de ayuda en línea, como «¿Qué significa?» (hallazgo V2-01).

---

## 3. Rendimiento

Mediana de 5 pasadas. Informe completo en [`lighthouse/v3/RESUMEN.md`](./lighthouse/v3/RESUMEN.md).

| Página | Móvil v2 → v3 | Escritorio v2 → v3 | TBT móvil | LCP móvil |
| :--- | :---: | :---: | ---: | ---: |
| Portada | 93 → **98** | 100 → 100 | 332 → 173 ms | 0,9 → 0,9 s |
| Acceso | 93 → **95** | 100 → 100 | 327 → 252 ms | 0,9 → 0,9 s |
| Ficha de servicio | 83 → **88** | 100 → 100 | 421 → 213 ms | 3,2 → 3,4 s |
| Perfil público | 84 → **86** | 100 → 100 | 383 → 265 ms | 3,2 → 3,5 s |
| Inicio con sesión | 81 → **83** | 100 → 100 | 416 → 440 ms | 3,4 → 3,1 s |
| Mis intercambios | 81 → **84** | 100 → 100 | 405 → 363 ms | 3,5 → 3,3 s |
| Intercambio | 80 → **83** | 100 → 99 | 403 → 333 ms | 3,6 → 3,6 s |
| Mi perfil | 82 → 79 | 100 → 99 | 400 → 405 ms | 3,4 → 3,9 s |

Accesibilidad y buenas prácticas: **100 en las 16 mediciones**. CLS: **0,000 en todas** (hasta 0,016 en la v2).

**Mi perfil en móvil baja tres puntos.** Entre pasadas hay más diferencia que esa: 74–80 en la v3 y 72–84 en la v2. El elemento medido es el primer contenido que llega en *streaming*. Se deja como está: volver a mostrar el subtítulo en móvil subiría la cifra sin que el contenido llegase antes.

**Por qué 5 pasadas.** Una primera medición con 3 pasadas dio peores resultados en Inicio con sesión (75), Mis intercambios (64) y Mi perfil (71). Para saber si era el rediseño:

1. Se midió la versión anterior (`dev`) el mismo día y en el mismo equipo: 60, 83 y 88.
2. Se repitió la versión nueva sin cambiar el código: Inicio con sesión pasó de 75 a 73 y luego a 82, y Mis intercambios, de 64 a 81.
3. Se probó a quitar la animación de las tarjetas: sin efecto (81 frente a 82).

La caída era variación del equipo, así que se repitió **todo** el conjunto con 5 pasadas, y esa es la tabla publicada. El 60 de Inicio con sesión en la versión anterior tenía otra causa: un salto de página (CLS de 0,557) cuando las recomendaciones del Hito 7 llegaban después del catálogo. Se corrigió en el bloque 8.3.

---

## 4. Hallazgos que estaban abiertos

| ID | Hallazgo | v3 | Detalle |
| :--- | :--- | :---: | :--- |
| G-10 🟡 | Barra de escritorio saturada | ✅ | Menú de cuenta con perfil, moderación y cerrar sesión |
| V2-02 🟢 | «Ofrecerme →» en las peticiones propias del tablón | ✅ | Las tarjetas ya no llevan ese texto: una flecha indica que se abren |
| G-13 🟢 | Emojis como iconos (resuelto en la v2 salvo en textos cercanos) | ✅ | No queda ninguno en la interfaz |
| M-03 🟡 | Quitar filtros de uno en uno y enlace a «Busco ayuda» sin resultados | 🟨 | Sin cambios |
| P-04 🟢 | Enlace para añadir la biografía desde el propio perfil público | 🟨 | Sin cambios |
| L-03 🟡 | «¿Has olvidado tu contraseña?» | 🟨 | Espera al envío de correos |
| V2-01 🟢 | Botones de ayuda en línea, de 16 px de alto | ⬜ | Excepción «en línea» de WCAG 2.5.8 |
| V2-03 🟢 | «Cómo funciona», en el pie, lleva a la portada de visitantes | ⬜ | Sin cambios |

De los 44 hallazgos de la v1 quedan **41 resueltos y 3 parciales**.

**Fuera de alcance, como en la v1 y la v2:** lector de pantalla real y teléfono Android real.
