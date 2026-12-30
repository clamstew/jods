---
title: Tamaño del bundle
description: Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada
---

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **1,88 kB** | Tu estado | `store` |
| `computed` | +404 B | Valores que siguen a otros valores | `computed` |
| `json` | +801 B | Una copia simple del store | `json` |
| `jods/react` | +1,17 kB | React | `useJods` |
| `jods/preact` | +517 B | Preact | `useJods` |
| `jods/element` | +1,18 kB | Web Components | `JodsElement` |
| `jods/html` | +2,93 kB | Plantillas HTML para ellos | `html` |
| `jods/history` | +1,60 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/persist` | +1,39 kB | Guardar en este dispositivo | `persist` |
| `jods/live` | +6,47 kB | Compartir con todos, y guardar | `persist`, `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +189 B | Ejecutar código después de un cambio | `onUpdate` |
| `diff` | +1,16 kB | Qué cambió entre dos copias | `diff` |
| `jods/diff` | +1,19 kB | El mismo `diff`, en su propia entrada | `diff` |
| `jods/html/hydrate` | +3,74 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +287 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +461 B | Listas que conservan sus filas | `reconcileList` |
| `jods/batch` | +108 B | Varias escrituras, una actualización | `batch` |
| `jods/stream` | +1,59 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +484 B | Traducciones | `i18n` |
| `jods/zod` | +27 B | Un nombre corto para Zod | `j` |

`computed`, `json` y `onUpdate` vienen de `jods`, igual que `store`. `diff` viene de `jods/diff`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,06 kB |
| `store` + `jods/element` + `jods/h` | 3,32 kB |
| `store` + `jods/element` + `jods/html` | 5,92 kB |
| `store` + `jods/react` | 3,04 kB |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 8,64 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 13,79 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 5,92 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 10,98 kB |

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
| `store` | 1,88 kB | 1,92 kB |
| `jods` | 3,22 kB | 3,29 kB |
| `jods/react` | 4,38 kB | 4,47 kB |
| `jods/preact` | 3,74 kB | 3,82 kB |
| `jods/element` | 2,14 kB | 2,14 kB |
| `jods/html` | 3,05 kB | 3,12 kB |
| `jods/html/hydrate` | 3,87 kB | 3,98 kB |
| `jods/web` | 5,91 kB | 5,99 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 584 B | 600 B |
| `jods/history` | 2,61 kB | 2,65 kB |
| `jods/batch` | 849 B | 871 B |
| `jods/persist` | 3,29 kB | 3,35 kB |
| `jods/live` | 8,39 kB | 8,52 kB |
| `jods/live/server` | 7,44 kB | 7,56 kB |
| `jods/stream` | 2,53 kB | 2,58 kB |
| `jods/i18n` | 624 B | 645 B |
| `jods/diff` | 1,75 kB | 1,76 kB |
| `jods/zod` | 100 B | ninguno |

`store` es la importación `{ store }` de `jods`. `jods` es toda la entrada principal.

## Cómo medimos {#how}

Todos los tamaños de esta página vienen de una sola medición (jods 6.2.2, 2026-12-30). [size-limit](https://github.com/ai/size-limit) empaqueta y minifica la importación con esbuild y luego la comprime con gzip. Resta los 46 B de un paquete vacío, lo mismo para cada biblioteca. Tu bundler puede dar números ligeramente distintos.

Para medir de nuevo y escribir los números nuevos en la documentación:

```bash
pnpm install
(cd docs && pnpm install) # tiene Redux Toolkit, para la comparación
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` solo indica qué está desactualizado.
