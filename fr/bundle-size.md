# Taille du bundle

> Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **2,99 ko** | Votre état | `store` |
| `computed` | +438 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +826 o | Une copie simple du store | `json` |
| `jods/react` | +1,28 ko | React | `useJods` |
| `jods/preact` | +504 o | Preact | `useJods` |
| `jods/element` | +1,43 ko | Web Components | `JodsElement` |
| `jods/html` | +3,28 ko | Des templates HTML pour eux | `html` |
| `jods/persist/local` | +1,54 ko | Enregistrer dans `localStorage` | `persist` |
| `jods/persist` | +3,58 ko | Enregistrer dans tout stockage, avec des versions et plus d'options | `persist` |
| `jods/history` | +1,52 ko | Annuler et voyager dans le temps | `history` |
| `jods/sync` | +4,30 ko | Synchroniser onglets ou appareils dans les deux sens | `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +44 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,16 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/diff` | +1,21 ko | Le même `diff`, dans sa propre entrée | `diff` |
| `jods/html/hydrate` | +4,10 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +275 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +445 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/persist/session` | +643 o | Enregistrer dans `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,28 ko | Enregistrer dans IndexedDB | `persist` |
| `jods/persist/adapters` | +289 o | IndexedDB pour `jods/persist` ; il y en a d'autres | `createIndexedDBStorage` |
| `jods/batch` | +230 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +1,69 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +475 o | Traductions | `i18n` |
| `jods/zod` | +26 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,42 ko |
| `store` + `jods/element` + `jods/h` | 4,68 ko |
| `store` + `jods/element` + `jods/html` | 7,65 ko |
| `store` + `jods/react` | 4,27 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 9,25 ko |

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
| `store` | 2,99 ko | 2,99 ko |
| `jods` | 4,32 ko | 4,33 ko |
| `jods/react` | 8,67 ko | 8,68 ko |
| `jods/preact` | 7,90 ko | 7,91 ko |
| `jods/element` | 2,57 ko | 2,70 ko |
| `jods/html` | 3,45 ko | 3,70 ko |
| `jods/html/hydrate` | 4,28 ko | 4,5 ko |
| `jods/h` | 424 o | 475 o |
| `jods/list` | 584 o | 600 o |
| `jods/persist/local` | 2,81 ko | 2,81 ko |
| `jods/persist/session` | 823 o | 823 o |
| `jods/persist/indexeddb` | 1,45 ko | 1,45 ko |
| `jods/persist` | 4,48 ko | 4,50 ko |
| `jods/persist/adapters` | 1,52 ko | 1,60 ko |
| `jods/history` | 3,75 ko | 3,75 ko |
| `jods/batch` | 1,51 ko | 1,60 ko |
| `jods/sync` | 5,01 ko | 5,02 ko |
| `jods/stream` | 3,13 ko | 3,20 ko |
| `jods/i18n` | 624 o | 700 o |
| `jods/diff` | 1,65 ko | 1,65 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 6.2.6, 2027-01-01). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
