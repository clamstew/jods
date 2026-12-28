# Tamaño del bundle

> Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **2,92 kB** | Tu estado | `store` |
| `computed` | +437 B | Valores que siguen a otros valores | `computed` |
| `json` | +776 B | Una copia simple del store | `json` |
| `jods/react` | +223 B | React | `useJods` |
| `jods/preact` | +137 B | Preact | `useJods` |
| `jods/element` | +1,43 kB | Web Components | `JodsElement` |
| `jods/html` | +2,90 kB | Plantillas HTML para ellos | `html` |
| `jods/persist/local` | +1,08 kB | Guardar en `localStorage` | `persist` |
| `jods/persist` | +3,51 kB | Guardar en cualquier almacenamiento, con versiones y más opciones | `persist` |
| `jods/history` | +1,51 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/sync` | +3,74 kB | Sincronizar pestañas o dispositivos en ambos sentidos | `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +43 B | Ejecutar código después de un cambio | `onUpdate` |
| `diff` | +1,16 kB | Qué cambió entre dos copias | `diff` |
| `jods/diff` | +1,17 kB | El mismo `diff`, en su propia entrada | `diff` |
| `jods/html/hydrate` | +3,67 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +273 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +447 B | Listas que conservan sus filas | `reconcileList` |
| `jods/persist/session` | +645 B | Guardar en `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,28 kB | Guardar en IndexedDB | `persist` |
| `jods/persist/adapters` | +283 B | IndexedDB para `jods/persist`; hay más como este | `createIndexedDBStorage` |
| `jods/batch` | +229 B | Varias escrituras, una actualización | `batch` |
| `jods/stream` | +1,70 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +477 B | Traducciones | `i18n` |
| `jods/zod` | +26 B | Un nombre corto para Zod | `j` |

`computed`, `json` y `onUpdate` vienen de `jods`, igual que `store`. `diff` viene de `jods/diff`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,35 kB |
| `store` + `jods/element` + `jods/h` | 4,60 kB |
| `store` + `jods/element` + `jods/html` | 7,20 kB |
| `store` + `jods/react` | 3,15 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 8,10 kB |

## ¿Es pequeño? {#compared}

Depende de con qué lo compares. Zustand, Valtio y Preact Signals son más pequeños que jods. Redux Toolkit es más grande en su uso habitual, con `configureStore` y `createSlice`. Solo `configureStore` son 2,44 kB, menos que jods. Consulta [los tamaños lado a lado](https://jods.run/es/benchmarks.md#size).

Si el tamaño es lo más importante:

- Usa `jods/persist/local` en vez de `jods/persist` cuando `localStorage` sea suficiente.
- Usa `jods/h` en vez de `jods/html` para Web Components. Entonces mantienes tú los elementos. Consulta [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which).
- Para un único widget pequeño, quizá no necesites jods. Consulta [a mano](https://jods.run/es/guides/web-components.md#by-hand).

## Entradas completas y límites {#whole-entries}

Esta parte es para quienes trabajan en jods. Muestra cada entrada con todo su contenido y el `store` que trae consigo. **No sumes estos números:** el código compartido contaría varias veces.

La CI falla cuando una entrada supera su límite en [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrada | Todo su contenido (gzip) | Límite |
| --- | ---: | ---: |
| `store` | 2,92 kB | 2,95 kB |
| `jods` | 4,21 kB | 4,25 kB |
| `jods/react` | 7,68 kB | 8,60 kB |
| `jods/preact` | 7,41 kB | 7,45 kB |
| `jods/element` | 2,46 kB | 2,70 kB |
| `jods/html` | 3,05 kB | 3,70 kB |
| `jods/html/hydrate` | 3,85 kB | 4,5 kB |
| `jods/h` | 424 B | 475 B |
| `jods/list` | 584 B | 600 B |
| `jods/persist/local` | 2,29 kB | 2,40 kB |
| `jods/persist/session` | 823 B | 823 B |
| `jods/persist/indexeddb` | 1,44 kB | 1,45 kB |
| `jods/persist` | 4,40 kB | 4,50 kB |
| `jods/persist/adapters` | 1,52 kB | 1,60 kB |
| `jods/history` | 3,70 kB | 3,70 kB |
| `jods/batch` | 1,51 kB | 1,60 kB |
| `jods/sync` | 4,43 kB | 4,50 kB |
| `jods/stream` | 3,13 kB | 3,20 kB |
| `jods/i18n` | 624 B | 700 B |
| `jods/diff` | 1,59 kB | 1,65 kB |
| `jods/zod` | 100 B | ninguno |

`store` es la importación `{ store }` de `jods`. `jods` es toda la entrada principal.

## Cómo medimos {#how}

Todos los tamaños de esta página vienen de una sola medición (jods 5.2.1, 2026-12-28). [size-limit](https://github.com/ai/size-limit) empaqueta y minifica la importación con esbuild y luego la comprime con gzip. Resta los 46 B de un paquete vacío, lo mismo para cada biblioteca. Tu bundler puede dar números ligeramente distintos.

Para medir de nuevo y escribir los números nuevos en la documentación:

```bash
pnpm install
(cd docs && pnpm install) # tiene Redux Toolkit, para la comparación
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` solo indica qué está desactualizado.
