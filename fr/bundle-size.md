# Taille du bundle

> Tailles gzip mesurées pour chaque point d'entrée de jods, et comment combiner les imports par sous-chemin

# 🪶 Taille du bundle

jods est modulaire à dessein. N'importez que ce que vous utilisez. Les sous-chemins inutilisés ajoutent **0 B** à votre bundle.

Les chiffres ci-dessous viennent de `pnpm build` + `pnpm size` (size-limit : bundle esbuild, minify, gzip) sur l'arbre actuel. Les entrées framework et Zod **excluent** leurs dépendances peer (`react`, `preact`, `react-router`, `@remix-run/*`, `zod`). Relancez la mesure en local avant de vous fier aux chiffres d'une autre machine. Les budgets se trouvent dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

Pour le contexte concurrentiel runtime/taille, voir [Benchmarks](https://jods.run/fr/benchmarks.md). Pour l'instantané de comparaison de la page d'accueil, voir [Comparaison](https://jods.run/fr/comparison.md).

## 📊 Tailles d'entrée mesurées (gzip)

| Entrée | Import | Gzip | Peers exclus |
| --- | --- | ---: | --- |
| Cœur `{ store }` | `import { store } from "jods"` | **4.95 kB** | - |
| `jods` principal complet | `import * from "jods"` | 6.70 kB | - |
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
| `jods/remix` | `jods/remix` | 13.99 kB | `react`, `@remix-run/*` |
| `jods/react-router` | `jods/react-router` | 14.01 kB | `react`, `react-router` |

:::note
`jods/zod` et `jods/remix` sont mesurés avec la même méthode size-limit que les entrées CI (ils ne figurent pas dans `.size-limit.json` aujourd'hui). La CI applique les budgets `{ store }` ≤ **5 kB**, `jods/batch` ≤ **1.8 kB**, `jods/element` ≤ **2 kB**, `jods/h` ≤ **500 B**, `jods/html` ≤ **3.1 kB**, `jods/list` ≤ **600 B**, `jods/persist/local` / `jods/persist/session` ≤ **750 B**, et `jods/persist/indexeddb` ≤ **1.2 kB**.
:::

## 🧩 Combiner les modules

Les imports par sous-chemin sont favorables au tree-shaking et indépendants des API optionnelles de l'entrée principale. N'incluez que les modules dont votre application a besoin.

### Store vanilla uniquement

```js
import { store, computed, json } from "jods";
```

**4.95 kB** gzip pour `{ store }` (l'entrée principale complète fait **6.70 kB** si vous importez tout depuis `"jods"`). Ajoutez `jods/batch` (**1.73 kB**) seulement quand vous avez besoin de mises à jour coalescées.

### Store + Web Components / modèles HTML

```js
import { store } from "jods";
import { define } from "jods/element";
// choisissez un helper de markup seulement si vous en avez besoin :
// import { h } from "jods/h";       // +401 B
// import { html } from "jods/html"; // +3.07 kB
// import { reconcileList } from "jods/list"; // +554 B
```

Store cœur + **1.96 kB** pour `jods/element`. Ajoutez `jods/h` (**398 B**) pour l'hyperscript ou `jods/html` (**3.05 kB**) pour les tagged templates. Ajoutez `jods/list` (**554 B**) pour les lignes avec clé. Les helpers inutilisés restent à 0 octet.

`JodsElement.render()` peut renvoyer un résultat `html\`...\``, ou un `Node` / `Node[]` depuis `h(...)`. L'élément monte `html` via `Symbol.for("jods.render")` et monte les nœuds avec `replaceChildren`. Importer `jods/element` n'entraîne ni `jods/html` ni `jods/list`.

### App React + persistance + annuler/rétablir

```js
import { store } from "jods";
import { useJods } from "jods/react";
import { persist } from "jods/persist";
import { history } from "jods/history";
```

Liaison React (**10.20 kB**, React lui-même non compté) + persist (**4.50 kB**) + history (**3.36 kB**), en plus du store cœur que vous utilisez déjà.

### React Router / Remix full-stack

```js
// React Router 7+
import { defineStore, useJods } from "jods/react-router";

// ou Remix
import { defineStore, useJods } from "jods/remix";
```

**13.97 kB** gzip pour l'entrée React Router (peers du framework exclus). Ajoutez `jods/persist`, `jods/sync`, `jods/stream` ou `jods/batch` seulement quand ces fonctionnalités apparaissent dans le graphe d'imports.

## 🛠️ Comment remesurer

```bash
pnpm build
pnpm size
```

Optionnel : `pnpm bench:size` pour la méthode inter-bibliothèques de `bench/bundle-size.mjs` utilisée sur la page [Benchmarks](https://jods.run/fr/benchmarks.md) (même idée, pipeline légèrement différent de size-limit).

## 💡 Conseils

- Préférez les imports nommés (`{ store }`) à `import * as jods` quand vous n'avez besoin que des API du cœur.
- Gardez les fonctionnalités optionnelles sur leurs sous-chemins (`jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, …) pour que les apps qui ne les importent jamais ne paient rien.
- Les hooks de framework vivent sur `jods/react`, `jods/preact`, `jods/remix` et `jods/react-router`. Un import vanilla de `jods` ne les tire pas.
