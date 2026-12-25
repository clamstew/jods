# Taille du bundle

> Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **3,32 ko** | Votre état | `store` |
| `computed` | +439 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +746 o | Une copie simple du store | `json` |
| `jods/react` | +228 o | React | `useJods` |
| `jods/preact` | +137 o | Preact | `useJods` |
| `jods/element` | +1,57 ko | Web Components | `JodsElement` |
| `jods/html` | +3,49 ko | Des templates HTML pour eux | `html` |
| `jods/persist/local` | +1,06 ko | Enregistrer dans `localStorage` | `persist` |
| `jods/persist` | +3,87 ko | Enregistrer dans tout stockage, avec des versions et plus d'options | `persist` |
| `jods/history` | +3,75 ko | Annuler et voyager dans le temps | `history` |
| `jods/sync` | +4,34 ko | Synchroniser onglets ou appareils dans les deux sens | `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +68 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,12 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/html/hydrate` | +4,20 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +278 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +419 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/persist/session` | +646 o | Enregistrer dans `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1,29 ko | Enregistrer dans IndexedDB | `persist` |
| `jods/persist/adapters` | +290 o | IndexedDB pour `jods/persist` ; il y en a d'autres | `createIndexedDBStorage` |
| `jods/batch` | +220 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +1,69 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +468 o | Traductions | `i18n` |
| `jods/zod` | +30 o | Un nom court pour Zod | `j` |

`computed`, `json`, `onUpdate` et `diff` viennent de `jods`, comme `store`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,89 ko |
| `store` + `jods/element` + `jods/h` | 5,15 ko |
| `store` + `jods/element` + `jods/html` | 8,33 ko |
| `store` + `jods/react` | 3,55 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 11,02 ko |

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
| `store` | 3,32 ko | 3,35 ko |
| `jods` | 4,97 ko | 5 ko |
| `jods/react` | 8,80 ko | 8,9 ko |
| `jods/preact` | 8,54 ko | 8,6 ko |
| `jods/element` | 3,05 ko | 3,1 ko |
| `jods/html` | 3,70 ko | 3,7 ko |
| `jods/html/hydrate` | 4,40 ko | 4,5 ko |
| `jods/h` | 424 o | 500 o |
| `jods/list` | 554 o | 600 o |
| `jods/persist/local` | 2,63 ko | 2,7 ko |
| `jods/persist/session` | 823 o | 823 o |
| `jods/persist/indexeddb` | 1,44 ko | 1,45 ko |
| `jods/persist` | 4,77 ko | 4,8 ko |
| `jods/persist/adapters` | 1,52 ko | 1,6 ko |
| `jods/history` | 7,12 ko | 7,15 ko |
| `jods/batch` | 1,89 ko | 2 ko |
| `jods/sync` | 5,05 ko | 5,1 ko |
| `jods/stream` | 3,47 ko | 3,6 ko |
| `jods/i18n` | 624 o | 1 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 5.0.0, 2026-12-25). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
