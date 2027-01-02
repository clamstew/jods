# Tamaño del bundle

> Lo que paga tu aplicación por jods, función por función, y el tamaño de cada punto de entrada

# 🪶 Tamaño del bundle

## ¿Cuánto paga mi aplicación? {#adds}

Un bundler solo toma lo que importas. Así que empieza con `store` y suma lo que uses:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `store` | **2,53 kB** | Tu estado | `store` |
| `computed` | +449 B | Valores que siguen a otros valores | `computed` |
| `json` | +839 B | Una copia simple del store | `json` |
| `jods/react` | +1,36 kB | React | `useJods` |
| `jods/preact` | +587 B | Preact | `useJods` |
| `jods/element` | +1,21 kB | Web Components | `JodsElement` |
| `jods/html` | +3,67 kB | Plantillas HTML para ellos | `html` |
| `jods/history` | +2,11 kB | Deshacer y viajar en el tiempo | `history` |
| `jods/live` | +8,08 kB | Compartir con todos, y guardar | `persist`, `sync` |

Tu framework y Zod no se cuentan, porque tu aplicación ya los tiene.

Todo lo demás:

| Función | Añade (gzip) | Para | Importas |
| --- | ---: | --- | --- |
| `onUpdate` | +244 B | Ejecutar código después de un cambio | `onUpdate` |
| `jods/diff` | +1,18 kB | Qué cambió entre dos estados | `diff` |
| `jods/html/hydrate` | +4,70 kB | Adoptar el HTML del servidor que coincide | `html` |
| `jods/h` | +286 B | Una forma más pequeña de crear elementos | `h` |
| `jods/list` | +711 B | Listas que conservan sus filas | `reconcileList` |
| `jods/batch` | +64 B | Cuando termina, la página ya está al día | `batch` |
| `jods/stream` | +1,55 kB | Eventos de un servidor a un store | `stream` |
| `jods/i18n` | +814 B | Traducciones | `i18n` |
| `jods/zod` | +28 B | Un nombre corto para Zod | `j` |

`computed`, `json` y `onUpdate` vienen de `jods`, igual que `store`. `diff` viene de `jods/diff`.

## Algunas aplicaciones completas {#apps}

Las funciones comparten código, así que juntas pueden costar un poco menos que la suma.

| Tu aplicación usa | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,73 kB |
| `store` + `jods/element` + `jods/h` | 4,00 kB |
| `store` + `jods/element` + `jods/html` | 7,35 kB |
| `store` + `jods/react` | 3,88 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 17,36 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 13,95 kB |

## ¿Es pequeño? {#compared}

Depende de con qué lo compares. Zustand, Valtio y Preact Signals son más pequeños que jods. Redux Toolkit es más grande en su uso habitual, con `configureStore` y `createSlice`. Solo `configureStore` son 2,44 kB, menos que jods. Consulta [los tamaños lado a lado](https://jods.run/es/benchmarks.md#size).

Si el tamaño es lo más importante:

- Para guardar uno o dos valores, `localStorage.setItem()` en un `onUpdate()` ocupa menos que `persist()` de `jods/live`.
- Usa `jods/h` en vez de `jods/html` para Web Components. Entonces mantienes tú los elementos. Consulta [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which).
- Para un único widget pequeño, quizá no necesites jods. Consulta [a mano](https://jods.run/es/guides/web-components.md#by-hand).

## Entradas completas y límites {#whole-entries}

Esta parte es para quienes trabajan en jods. Muestra cada entrada con todo su contenido y el `store` que trae consigo. **No sumes estos números:** el código compartido contaría varias veces.

La CI falla cuando una entrada supera su límite en [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrada | Todo su contenido (gzip) | Límite |
| --- | ---: | ---: |
| `store` | 2,53 kB | 2,53 kB |
| `jods` | 3,96 kB | 3,97 kB |
| `jods/react` | 5,19 kB | 5,19 kB |
| `jods/preact` | 4,56 kB | 4,57 kB |
| `jods/element` | 2,31 kB | 2,33 kB |
| `jods/html` | 3,82 kB | 3,83 kB |
| `jods/html/hydrate` | 4,88 kB | 4,88 kB |
| `jods/web` | 7,34 kB | 7,35 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 831 B | 840 B |
| `jods/history` | 3,18 kB | 3,19 kB |
| `jods/batch` | 893 B | 900 B |
| `jods/live` | 10,64 kB | 10,65 kB |
| `jods/live/server` | 9,33 kB | 9,34 kB |
| `jods/stream` | 2,59 kB | 2590 B |
| `jods/i18n` | 975 B | 985 B |
| `jods/diff` | 1,61 kB | 1,65 kB |
| `jods/zod` | 100 B | ninguno |

`store` es la importación `{ store }` de `jods`. `jods` es toda la entrada principal.

## Cómo medimos {#how}

Todos los tamaños de esta página vienen de una sola medición (jods 7.0.0, 2027-01-02). [size-limit](https://github.com/ai/size-limit) empaqueta y minifica la importación con esbuild y luego la comprime con gzip. Resta los 46 B de un paquete vacío, lo mismo para cada biblioteca. Tu bundler puede dar números ligeramente distintos.

Para medir de nuevo y escribir los números nuevos en la documentación:

```bash
pnpm install
(cd docs && pnpm install) # tiene Redux Toolkit, para la comparación
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` solo indica qué está desactualizado.
