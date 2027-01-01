# Tamaño del bundle

> Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **2,99 kB** | Tu estado | `store` |
| `computed` | +438 B | Valores que siguen a otros valores | `computed` |
| `json` | +826 B | Una copia simple del store | `json` |
| `jods/react` | +1,28 kB | React | `useJods` |
| `jods/preact` | +504 B | Preact | `useJods` |
| `jods/element` | +1,43 kB | Web Components | `JodsElement` |
| `jods/html` | +3,28 kB | Plantillas HTML para ellos | `html` |
| `jods/persist/local` | +1,54 kB | Guardar en `localStorage` | `persist` |
| `jods/persist` | +3,58 kB | Guardar en cualquier almacenamiento, con versiones y más opciones | `persist` |
| `jods/history` | +1,52 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/sync` | +4,30 kB | Sincronizar pestañas o dispositivos en ambos sentidos | `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +44 B | Ejecutar código después de un cambio | `onUpdate` |
| `diff` | +1,16 kB | Qué cambió entre dos copias | `diff` |
| `jods/diff` | +1,21 kB | El mismo `diff`, en su propia entrada | `diff` |
| `jods/html/hydrate` | +4,10 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +275 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +445 B | Listas que conservan sus filas | `reconcileList` |
| `jods/persist/session` | +643 B | Guardar en `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,28 kB | Guardar en IndexedDB | `persist` |
| `jods/persist/adapters` | +289 B | IndexedDB para `jods/persist`; hay más como este | `createIndexedDBStorage` |
| `jods/batch` | +230 B | Varias escrituras, una actualización | `batch` |
| `jods/stream` | +1,69 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +475 B | Traducciones | `i18n` |
| `jods/zod` | +26 B | Un nombre corto para Zod | `j` |

`computed`, `json` y `onUpdate` vienen de `jods`, igual que `store`. `diff` viene de `jods/diff`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,42 kB |
| `store` + `jods/element` + `jods/h` | 4,68 kB |
| `store` + `jods/element` + `jods/html` | 7,65 kB |
| `store` + `jods/react` | 4,27 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 9,25 kB |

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
| `store` | 2,99 kB | 2,99 kB |
| `jods` | 4,32 kB | 4,33 kB |
| `jods/react` | 8,67 kB | 8,68 kB |
| `jods/preact` | 7,90 kB | 7,91 kB |
| `jods/element` | 2,57 kB | 2,70 kB |
| `jods/html` | 3,45 kB | 3,70 kB |
| `jods/html/hydrate` | 4,28 kB | 4,5 kB |
| `jods/h` | 424 B | 475 B |
| `jods/list` | 584 B | 600 B |
| `jods/persist/local` | 2,81 kB | 2,81 kB |
| `jods/persist/session` | 823 B | 823 B |
| `jods/persist/indexeddb` | 1,45 kB | 1,45 kB |
| `jods/persist` | 4,48 kB | 4,50 kB |
| `jods/persist/adapters` | 1,52 kB | 1,60 kB |
| `jods/history` | 3,75 kB | 3,75 kB |
| `jods/batch` | 1,51 kB | 1,60 kB |
| `jods/sync` | 5,01 kB | 5,02 kB |
| `jods/stream` | 3,13 kB | 3,20 kB |
| `jods/i18n` | 624 B | 700 B |
| `jods/diff` | 1,65 kB | 1,65 kB |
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
