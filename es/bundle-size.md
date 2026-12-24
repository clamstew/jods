# Tamaño del bundle

> Tamaños gzip medidos para cada punto de entrada de jods, y cómo combinar importaciones por subruta

# 🪶 Tamaño del bundle

jods es modular a propósito. Importa solo lo que uses. Las subrutas no usadas añaden **0 B** a tu bundle.

Las cifras de abajo proceden de `pnpm build` + `pnpm size` (size-limit: bundle con esbuild, minify y gzip) en el árbol actual. Las entradas de frameworks y de Zod **excluyen** sus dependencias peer (`react`, `preact`, `react-router`, `@remix-run/*`, `zod`). Vuelve a medir en local antes de fiarte de los números de otra máquina. Los presupuestos están en [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

Para el contexto competitivo de rendimiento y tamaño, consulta [Benchmarks](https://jods.run/es/benchmarks.md). Para la instantánea de comparación de la página de inicio, consulta [Comparación](https://jods.run/es/comparison.md).

## 📊 Tamaños medidos de las entradas (gzip)

| Entrada | Importación | Gzip | Peers excluidos |
| --- | --- | ---: | --- |
| Núcleo `{ store }` | `import { store } from "jods"` | **4.95 kB** | - |
| `jods` principal completo | `import * from "jods"` | 6.70 kB | - |
| `jods/batch` | `jods/batch` | 1.73 kB | - |
| `jods/element` | `jods/element` | 1.99 kB | - |
| `jods/h` | `jods/h` | 398 B | - |
| `jods/html` | `jods/html` | 3.05 kB | - |
| `jods/list` | `jods/list` | 554 B | - |
| `jods/i18n` | `jods/i18n` | 624 B | - |
| `jods/history` | `jods/history` | 3.36 kB | - |
| `jods/persist` | `jods/persist` | 4.50 kB | - |
| `jods/persist/local` | `jods/persist/local` | 747 B | - |
| `jods/persist/session` | `jods/persist/session` | 747 B | - |
| `jods/persist/indexeddb` | `jods/persist/indexeddb` | 1.10 kB | - |
| `jods/persist/adapters` | `jods/persist/adapters` | 1.52 kB | - |
| `jods/sync` | `jods/sync` | 5.28 kB | - |
| `jods/stream` | `jods/stream` | 3.28 kB | - |
| `jods/zod` | `jods/zod` | 1.20 kB | `zod` |
| `jods/react` | `jods/react` | 10.20 kB | `react`, `react-dom` |
| `jods/preact` | `jods/preact` | 9.92 kB | `preact` |
| `jods/remix` | `jods/remix` | 12.93 kB | `react`, `@remix-run/*` |
| `jods/react-router` | `jods/react-router` | 12.95 kB | `react`, `react-router` |

:::note
`jods/zod` y `jods/remix` se miden con el mismo método size-limit que las entradas de CI (hoy no están en `.size-limit.json`). CI aplica los presupuestos `{ store }` ≤ **5 kB**, `jods/batch` ≤ **1.8 kB**, `jods/element` ≤ **2 kB**, `jods/h` ≤ **500 B**, `jods/html` ≤ **3.1 kB**, `jods/list` ≤ **600 B**, `jods/persist/local` / `jods/persist/session` ≤ **750 B**, y `jods/persist/indexeddb` ≤ **1.2 kB**.
:::

## 🧩 Combinar módulos

Las importaciones por subruta son amigables con el tree-shaking e independientes de las APIs opcionales de la entrada principal. Incluye solo los módulos que tu aplicación necesita.

### Solo el store vanilla

```js
import { store, computed, json } from "jods";
```

**4.95 kB** gzip para `{ store }` (la entrada principal completa es **6.70 kB** si importas todo desde `"jods"`). Añade `jods/batch` (**1.73 kB**) solo cuando necesites actualizaciones coalescidas.

### Store + Web Components / plantillas HTML

```js
import { store } from "jods";
import { define } from "jods/element";
// elige un helper de markup solo si lo necesitas:
// import { h } from "jods/h";       // +401 B
// import { html } from "jods/html"; // +3.07 kB
// import { reconcileList } from "jods/list"; // +554 B
```

Store núcleo + **1.96 kB** para `jods/element`. Añade `jods/h` (**398 B**) para hyperscript o `jods/html` (**3.05 kB**) para tagged templates. Añade `jods/list` (**554 B**) para filas con clave. Los helpers no usados se quedan en 0 bytes.

`JodsElement.render()` puede devolver un resultado `html\`...\``, o un `Node` / `Node[]` de `h(...)`. El elemento monta `html` a través de `Symbol.for("jods.render")` y monta nodos con `replaceChildren`. Importar `jods/element` no arrastra `jods/html` ni `jods/list`.

### App React + persistencia + deshacer/rehacer

```js
import { store } from "jods";
import { useJods } from "jods/react";
import { persist } from "jods/persist";
import { history } from "jods/history";
```

Enlace con React (**10.20 kB**, sin contar React) + persist (**4.50 kB**) + history (**3.36 kB**), encima del store núcleo que ya usas.

### React Router / Remix full-stack

```js
// React Router 7+
import { defineStore, useJods } from "jods/react-router";

// o Remix
import { defineStore, useJods } from "jods/remix";
```

**12.95 kB** gzip para la entrada de React Router (peers del framework excluidos). Añade `jods/persist`, `jods/sync`, `jods/stream` o `jods/batch` solo cuando esas funciones aparezcan en el grafo de importaciones.

## 🛠️ Cómo volver a medir

```bash
pnpm build
pnpm size
```

Opcional: `pnpm bench:size` para el método entre bibliotecas de `bench/bundle-size.mjs` usado en la página de [Benchmarks](https://jods.run/es/benchmarks.md) (la misma idea, con un pipeline algo distinto al de size-limit).

## 💡 Consejos

- Prefiere importaciones con nombre (`{ store }`) frente a `import * as jods` cuando solo necesitas las APIs del núcleo.
- Mantén las funciones opcionales en sus subrutas (`jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, …) para que las apps que nunca las importan no paguen nada.
- Los hooks de framework viven en `jods/react`, `jods/preact`, `jods/remix` y `jods/react-router`. Una importación vanilla de `jods` no los incluye.
