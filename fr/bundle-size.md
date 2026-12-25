# Taille du bundle

> Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **4,48 ko** | Votre état | `store` |
| `computed` | +391 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +977 o | Une copie simple du store | `json` |
| `jods/react` | +200 o | React | `useJods` |
| `jods/preact` | +118 o | Preact | `useJods` |
| `jods/element` | +1,79 ko | Web Components | `JodsElement` |
| `jods/html` | +2,99 ko | Des templates HTML pour eux | `html` |
| `jods/persist/local` | +1,02 ko | Enregistrer dans `localStorage` | `persist` |
| `jods/persist` | +4,06 ko | Enregistrer dans tout stockage, avec des versions et plus d'options | `persist` |
| `jods/history` | +3,54 ko | Annuler et voyager dans le temps | `history` |
| `jods/sync` | +4,63 ko | Synchroniser onglets ou appareils dans les deux sens | `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +65 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,35 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/react-router` | +3,62 ko | React Router | `defineStore`, `useJods` |
| `jods/remix` | +3,59 ko | Remix | `defineStore`, `useJods` |
| `jods/html/hydrate` | +4,17 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +289 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +396 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/persist/session` | +627 o | Enregistrer dans `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,25 ko | Enregistrer dans IndexedDB | `persist` |
| `jods/persist/adapters` | +295 o | IndexedDB pour `jods/persist` ; il y en a d'autres | `createIndexedDBStorage` |
| `jods/batch` | +892 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +2,33 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +474 o | Traductions | `i18n` |
| `jods/zod` | +32 o | Un nom court pour Zod | `j` |

`computed`, `json`, `onUpdate` et `diff` viennent de `jods`, comme `store`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 6,27 ko |
| `store` + `jods/element` + `jods/h` | 6,54 ko |
| `store` + `jods/element` + `jods/html` | 9,20 ko |
| `store` + `jods/react` | 4,68 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 12,12 ko |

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
| `store` | 4,48 ko | 5 ko |
| `jods` | 6,29 ko | 6,8 ko |
| `jods/react` | 10,09 ko | 12 ko |
| `jods/preact` | 9,82 ko | 10 ko |
| `jods/react-router` | 13,01 ko | 15 ko |
| `jods/remix` | 12,99 ko | aucune |
| `jods/element` | 2,10 ko | 2,1 ko |
| `jods/html` | 3,21 ko | 3,22 ko |
| `jods/html/hydrate` | 4,40 ko | 4,5 ko |
| `jods/h` | 424 o | 500 o |
| `jods/list` | 554 o | 600 o |
| `jods/persist/local` | 1,22 ko | 1,22 ko |
| `jods/persist/session` | 820 o | 820 o |
| `jods/persist/indexeddb` | 1,44 ko | 1,45 ko |
| `jods/persist` | 5,00 ko | 5 ko |
| `jods/persist/adapters` | 1,52 ko | 3 ko |
| `jods/history` | 3,99 ko | 4 ko |
| `jods/batch` | 1,70 ko | 1,8 ko |
| `jods/sync` | 5,30 ko | 5,3 ko |
| `jods/stream` | 3,26 ko | 4 ko |
| `jods/i18n` | 624 o | 1 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 4.10.0, 2026-12-25). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
