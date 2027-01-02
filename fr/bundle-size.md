# Taille du bundle

> Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **2,53 ko** | Votre état | `store` |
| `computed` | +449 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +839 o | Une copie simple du store | `json` |
| `jods/react` | +1,36 ko | React | `useJods` |
| `jods/preact` | +587 o | Preact | `useJods` |
| `jods/element` | +1,21 ko | Web Components | `JodsElement` |
| `jods/html` | +3,67 ko | Des templates HTML pour eux | `html` |
| `jods/history` | +2,11 ko | Annuler et voyager dans le temps | `history` |
| `jods/live` | +8,08 ko | Partager avec tout le monde, et enregistrer | `persist`, `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +244 o | Exécuter du code après un changement | `onUpdate` |
| `jods/diff` | +1,18 ko | Ce qui a changé entre deux états | `diff` |
| `jods/html/hydrate` | +4,70 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +286 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +711 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/batch` | +64 o | Quand il se termine, la page est à jour | `batch` |
| `jods/stream` | +1,55 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +814 o | Traductions | `i18n` |
| `jods/zod` | +28 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,73 ko |
| `store` + `jods/element` + `jods/h` | 4,00 ko |
| `store` + `jods/element` + `jods/html` | 7,35 ko |
| `store` + `jods/react` | 3,88 ko |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 17,36 ko |
| `store` + `jods/react` + `jods/live` + `jods/history` | 13,95 ko |

## Est-ce petit ? {#compared}

Tout dépend de la comparaison. Zustand, Valtio et Preact Signals sont plus petits que jods. Redux Toolkit est plus gros dans son usage habituel, avec `configureStore` et `createSlice`. `configureStore` seul fait 2,44 ko, moins que jods. Voir [les tailles côte à côte](https://jods.run/fr/benchmarks.md#size).

Si la taille compte avant tout :

- Pour enregistrer une ou deux valeurs, `localStorage.setItem()` dans un `onUpdate()` est plus petit que `persist()` de `jods/live`.
- Utilisez `jods/h` au lieu de `jods/html` pour les Web Components. Vous gérez alors les éléments vous-même. Voir [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which).
- Pour un seul petit widget, vous n'avez peut-être pas besoin de jods. Voir [à la main](https://jods.run/fr/guides/web-components.md#by-hand).

## Entrées complètes et limites {#whole-entries}

Cette partie s'adresse aux personnes qui travaillent sur jods. Elle montre chaque entrée avec tout son contenu, et le `store` qu'elle apporte. **N'additionnez pas ces chiffres :** le code partagé compterait plusieurs fois.

La CI échoue quand une entrée dépasse sa limite dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrée | Tout son contenu (gzip) | Limite |
| --- | ---: | ---: |
| `store` | 2,53 ko | 2,53 ko |
| `jods` | 3,96 ko | 3,97 ko |
| `jods/react` | 5,19 ko | 5,19 ko |
| `jods/preact` | 4,56 ko | 4,57 ko |
| `jods/element` | 2,31 ko | 2,33 ko |
| `jods/html` | 3,82 ko | 3,83 ko |
| `jods/html/hydrate` | 4,88 ko | 4,88 ko |
| `jods/web` | 7,34 ko | 7,35 ko |
| `jods/h` | 424 o | 442 o |
| `jods/list` | 831 o | 840 o |
| `jods/history` | 3,18 ko | 3,19 ko |
| `jods/batch` | 893 o | 900 o |
| `jods/live` | 10,64 ko | 10,65 ko |
| `jods/live/server` | 9,33 ko | 9,34 ko |
| `jods/stream` | 2,59 ko | 2590 o |
| `jods/i18n` | 975 o | 985 o |
| `jods/diff` | 1,61 ko | 1,65 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 7.0.0, 2027-01-02). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
