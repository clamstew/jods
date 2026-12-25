# Tamaño del bundle

> Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **3,32 kB** | Tu estado | `store` |
| `computed` | +437 B | Valores que siguen a otros valores | `computed` |
| `json` | +783 B | Una copia simple del store | `json` |
| `jods/react` | +229 B | React | `useJods` |
| `jods/preact` | +139 B | Preact | `useJods` |
| `jods/element` | +1,57 kB | Web Components | `JodsElement` |
| `jods/html` | +3,49 kB | Plantillas HTML para ellos | `html` |
| `jods/persist/local` | +1,09 kB | Guardar en `localStorage` | `persist` |
| `jods/persist` | +3,89 kB | Guardar en cualquier almacenamiento, con versiones y más opciones | `persist` |
| `jods/history` | +3,76 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/sync` | +4,38 kB | Sincronizar pestañas o dispositivos en ambos sentidos | `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +48 B | Ejecutar código después de un cambio | `onUpdate` |
| `diff` | +1,15 kB | Qué cambió entre dos copias | `diff` |
| `jods/html/hydrate` | +4,20 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +278 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +419 B | Listas que conservan sus filas | `reconcileList` |
| `jods/persist/session` | +647 B | Guardar en `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,29 kB | Guardar en IndexedDB | `persist` |
| `jods/persist/adapters` | +290 B | IndexedDB para `jods/persist`; hay más como este | `createIndexedDBStorage` |
| `jods/batch` | +233 B | Varias escrituras, una actualización | `batch` |
| `jods/stream` | +1,70 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +468 B | Traducciones | `i18n` |
| `jods/zod` | +30 B | Un nombre corto para Zod | `j` |

`computed`, `json`, `onUpdate` y `diff` vienen de `jods`, igual que `store`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,90 kB |
| `store` + `jods/element` + `jods/h` | 5,15 kB |
| `store` + `jods/element` + `jods/html` | 8,33 kB |
| `store` + `jods/react` | 3,55 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 11,05 kB |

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
| `store` | 3,32 kB | 3,35 kB |
| `jods` | 5,00 kB | 5 kB |
| `jods/react` | 8,85 kB | 8,9 kB |
| `jods/preact` | 8,58 kB | 8,6 kB |
| `jods/element` | 3,05 kB | 3,1 kB |
| `jods/html` | 3,70 kB | 3,7 kB |
| `jods/html/hydrate` | 4,40 kB | 4,5 kB |
| `jods/h` | 424 B | 500 B |
| `jods/list` | 554 B | 600 B |
| `jods/persist/local` | 2,66 kB | 2,7 kB |
| `jods/persist/session` | 823 B | 823 B |
| `jods/persist/indexeddb` | 1,44 kB | 1,45 kB |
| `jods/persist` | 4,79 kB | 4,8 kB |
| `jods/persist/adapters` | 1,52 kB | 1,6 kB |
| `jods/history` | 7,13 kB | 7,15 kB |
| `jods/batch` | 1,88 kB | 2 kB |
| `jods/sync` | 5,08 kB | 5,1 kB |
| `jods/stream` | 3,49 kB | 3,6 kB |
| `jods/i18n` | 624 B | 1 kB |
| `jods/zod` | 100 B | ninguno |

`store` es la importación `{ store }` de `jods`. `jods` es toda la entrada principal.

## Cómo medimos {#how}

Todos los tamaños de esta página vienen de una sola medición (jods 5.0.2, 2026-12-25). [size-limit](https://github.com/ai/size-limit) empaqueta y minifica la importación con esbuild y luego la comprime con gzip. Resta los 46 B de un paquete vacío, lo mismo para cada biblioteca. Tu bundler puede dar números ligeramente distintos.

Para medir de nuevo y escribir los números nuevos en la documentación:

```bash
pnpm install
(cd docs && pnpm install) # tiene Redux Toolkit, para la comparación
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` solo indica qué está desactualizado.
