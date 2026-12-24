# Taille du bundle

> Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **4,95 ko** | Votre état | `store` |
| `computed` | +386 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +830 o | Une copie simple du store | `json` |
| `jods/react` | +197 o | React | `useJods` |
| `jods/preact` | +116 o | Preact | `useJods` |
| `jods/element` | +1,80 ko | Web Components | `JodsElement` |
| `jods/html` | +2,97 ko | Des templates HTML pour eux | `html` |
| `jods/persist/local` | +896 o | Enregistrer dans `localStorage` | `persist` |
| `jods/persist` | +3,62 ko | Enregistrer dans tout stockage, avec des versions et plus d'options | `persist` |
| `jods/history` | +2,91 ko | Annuler et voyager dans le temps | `history` |
| `jods/sync` | +4,59 ko | Synchroniser onglets ou appareils dans les deux sens | `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +66 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,32 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/react-router` | +3,63 ko | React Router | `defineStore`, `useJods` |
| `jods/remix` | +3,60 ko | Remix | `defineStore`, `useJods` |
| `jods/h` | +260 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +389 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/persist/session` | +567 o | Enregistrer dans `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +982 o | Enregistrer dans IndexedDB | `persist` |
| `jods/persist/adapters` | +289 o | IndexedDB pour `jods/persist` ; il y en a d'autres | `createIndexedDBStorage` |
| `jods/batch` | +833 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +2,27 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +468 o | Traductions | `i18n` |
| `jods/zod` | +29 o | Un nom court pour Zod | `j` |

`computed`, `json`, `onUpdate` et `diff` viennent de `jods`, comme `store`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 6,75 ko |
| `store` + `jods/element` + `jods/h` | 7,00 ko |
| `store` + `jods/element` + `jods/html` | 9,67 ko |
| `store` + `jods/react` | 5,15 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 11,56 ko |

## Est-ce petit ? {#compared}

Tout dépend de la comparaison. Zustand, Valtio et Preact Signals sont plus petits que jods. Redux Toolkit est plus gros dans son usage habituel, avec `configureStore` et `createSlice`. `configureStore` seul fait 2,44 ko, moins que jods. Voir [les tailles côte à côte](https://jods.run/fr/benchmarks.md#size).

Si la taille compte avant tout :

- Utilisez `jods/persist/local` au lieu de `jods/persist` quand `localStorage` suffit.
- Utilisez `jods/h` au lieu de `jods/html` pour les Web Components. Vous gérez alors les éléments vous-même. Voir [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which).
- Pour un seul petit widget, vous n'avez peut-être pas besoin de jods. Voir [à la main](https://jods.run/fr/guides/web-components.md#by-hand).

## Entrées complètes et limites {#whole-entries}

Cette partie s'adresse aux personnes qui travaillent sur jods. Elle montre chaque entrée avec tout son contenu, et le `store` qu'elle apporte. **N'additionnez pas ces chiffres :** le code partagé compterait plusieurs fois.

La CI échoue quand une entrée dépasse sa limite dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrée | Tout son contenu (gzip) | Limite |
| --- | ---: | ---: |
| `store` | 4,95 ko | 5 ko |
| `jods` | 6,73 ko | 6,8 ko |
| `jods/react` | 10,25 ko | 12 ko |
| `jods/preact` | 9,97 ko | 10 ko |
| `jods/react-router` | 13,02 ko | 15 ko |
| `jods/remix` | 12,99 ko | aucune |
| `jods/element` | 2,10 ko | 2,1 ko |
| `jods/html` | 3,20 ko | 3,2 ko |
| `jods/h` | 398 o | 500 o |
| `jods/list` | 554 o | 600 o |
| `jods/persist/local` | 1,12 ko | 1,12 ko |
| `jods/persist/session` | 769 o | 770 o |
| `jods/persist/indexeddb` | 1,21 ko | 1,21 ko |
| `jods/persist` | 4,56 ko | 5 ko |
| `jods/persist/adapters` | 1,52 ko | 3 ko |
| `jods/history` | 3,36 ko | 4 ko |
| `jods/batch` | 1,73 ko | 1,8 ko |
| `jods/sync` | 5,30 ko | 5,3 ko |
| `jods/stream` | 3,28 ko | 4 ko |
| `jods/i18n` | 624 o | 1 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 4.4.1, 2026-12-24). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
