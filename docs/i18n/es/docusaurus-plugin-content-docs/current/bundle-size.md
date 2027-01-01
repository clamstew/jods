---
title: Tamaño del bundle
description: Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada
---

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **2,35 kB** | Tu estado | `store` |
| `computed` | +410 B | Valores que siguen a otros valores | `computed` |
| `json` | +832 B | Una copia simple del store | `json` |
| `jods/react` | +1,33 kB | React | `useJods` |
| `jods/preact` | +587 B | Preact | `useJods` |
| `jods/element` | +1,16 kB | Web Components | `JodsElement` |
| `jods/html` | +3,52 kB | Plantillas HTML para ellos | `html` |
| `jods/history` | +2,15 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/persist` | +1,87 kB | Guardar en este dispositivo | `persist` |
| `jods/live` | +7,13 kB | Compartir con todos, y guardar | `persist`, `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +184 B | Ejecutar código después de un cambio | `onUpdate` |
| `jods/diff` | +1,18 kB | Qué cambió entre dos estados | `diff` |
| `jods/html/hydrate` | +4,60 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +288 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +458 B | Listas que conservan sus filas | `reconcileList` |
| `jods/batch` | +119 B | Cuando termina, la página ya está al día | `batch` |
| `jods/stream` | +1,61 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +679 B | Traducciones | `i18n` |
| `jods/zod` | +27 B | Un nombre corto para Zod | `j` |

`computed`, `json` y `onUpdate` vienen de `jods`, igual que `store`. `diff` viene de `jods/diff`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,51 kB |
| `store` + `jods/element` + `jods/h` | 3,77 kB |
| `store` + `jods/element` + `jods/html` | 6,97 kB |
| `store` + `jods/react` | 3,67 kB |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 10,72 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 16,04 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 7,49 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 12,81 kB |

## ¿Es pequeño? {#compared}

Depende de con qué lo compares. Zustand, Valtio y Preact Signals son más pequeños que jods. Redux Toolkit es más grande en su uso habitual, con `configureStore` y `createSlice`. Solo `configureStore` son 2,44 kB, menos que jods. Consulta [los tamaños lado a lado](./benchmarks#size).

Si el tamaño es lo más importante:

- Si un store es solo para este dispositivo, usa `persist()` de `jods/persist`. El de `jods/live` trae lo que hace falta para compartir. Para guardar uno o dos valores, `localStorage.setItem()` en un `onUpdate()` ocupa menos.
- Usa `jods/h` en vez de `jods/html` para Web Components. Entonces mantienes tú los elementos. Consulta [Cuándo usar cuál](./guides/web-components#when-to-use-which).
- Para un único widget pequeño, quizá no necesites jods. Consulta [a mano](./guides/web-components#by-hand).

## Entradas completas y límites {#whole-entries}

Esta parte es para quienes trabajan en jods. Muestra cada entrada con todo su contenido y el `store` que trae consigo. **No sumes estos números:** el código compartido contaría varias veces.

La CI falla cuando una entrada supera su límite en [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrada | Todo su contenido (gzip) | Límite |
| --- | ---: | ---: |
| `store` | 2,35 kB | 2,36 kB |
| `jods` | 3,74 kB | 3,74 kB |
| `jods/react` | 4,96 kB | 4,99 kB |
| `jods/preact` | 4,32 kB | 4,33 kB |
| `jods/element` | 2,13 kB | 2,14 kB |
| `jods/html` | 3,65 kB | 3,66 kB |
| `jods/html/hydrate` | 4,77 kB | 4,78 kB |
| `jods/web` | 6,97 kB | 6,97 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 584 B | 600 B |
| `jods/history` | 3,09 kB | 3,21 kB |
| `jods/batch` | 856 B | 871 B |
| `jods/persist` | 4,25 kB | 4,26 kB |
| `jods/live` | 9,51 kB | 9,52 kB |
| `jods/live/server` | 8,73 kB | 8,88 kB |
| `jods/stream` | 2,55 kB | 2,58 kB |
| `jods/i18n` | 846 B | 850 B |
| `jods/diff` | 1,61 kB | 1,65 kB |
| `jods/zod` | 100 B | ninguno |

`store` es la importación `{ store }` de `jods`. `jods` es toda la entrada principal.

## Cómo medimos {#how}

Todos los tamaños de esta página vienen de una sola medición (jods 6.2.6, 2027-01-01). [size-limit](https://github.com/ai/size-limit) empaqueta y minifica la importación con esbuild y luego la comprime con gzip. Resta los 46 B de un paquete vacío, lo mismo para cada biblioteca. Tu bundler puede dar números ligeramente distintos.

Para medir de nuevo y escribir los números nuevos en la documentación:

```bash
pnpm install
(cd docs && pnpm install) # tiene Redux Toolkit, para la comparación
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` solo indica qué está desactualizado.
