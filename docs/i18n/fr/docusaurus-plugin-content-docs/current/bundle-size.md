---
title: Taille du bundle
description: Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée
---

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **2,98 ko** | Votre état | `store` |
| `computed` | +441 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +776 o | Une copie simple du store | `json` |
| `jods/react` | +1,28 ko | React | `useJods` |
| `jods/preact` | +504 o | Preact | `useJods` |
| `jods/element` | +1,43 ko | Web Components | `JodsElement` |
| `jods/html` | +2,90 ko | Des templates HTML pour eux | `html` |
| `jods/history` | +1,52 ko | Annuler et voyager dans le temps | `history` |
| `jods/live` | +6,00 ko | Enregistrer sur l'appareil, et partager avec tout le monde | `persist`, `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +47 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,16 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/diff` | +1,16 ko | Le même `diff`, dans sa propre entrée | `diff` |
| `jods/html/hydrate` | +3,67 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +274 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +448 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/batch` | +230 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +1,69 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +478 o | Traductions | `i18n` |
| `jods/zod` | +26 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4,41 ko |
| `store` + `jods/element` + `jods/h` | 4,67 ko |
| `store` + `jods/element` + `jods/html` | 7,27 ko |
| `store` + `jods/react` | 4,26 ko |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 9,19 ko |
| `store` + `jods/react` + `jods/live` + `jods/history` | 9,19 ko |

## Est-ce petit ? {#compared}

Tout dépend de la comparaison. Zustand, Valtio et Preact Signals sont plus petits que jods. Redux Toolkit est plus gros dans son usage habituel, avec `configureStore` et `createSlice`. `configureStore` seul fait 2,44 ko, moins que jods. Voir [les tailles côte à côte](./benchmarks#size).

Si la taille compte avant tout :

- `persist()` et `sync()` sont faits des mêmes pièces. Avec l'un des deux dans votre application, l'autre ajoute peu. Pour enregistrer une ou deux valeurs, `localStorage.setItem()` dans un `onUpdate()` est plus petit.
- Utilisez `jods/h` au lieu de `jods/html` pour les Web Components. Vous gérez alors les éléments vous-même. Voir [Quand utiliser quoi](./guides/web-components#when-to-use-which).
- Pour un seul petit widget, vous n'avez peut-être pas besoin de jods. Voir [à la main](./guides/web-components#by-hand).

## Entrées complètes et limites {#whole-entries}

Cette partie s'adresse aux personnes qui travaillent sur jods. Elle montre chaque entrée avec tout son contenu, et le `store` qu'elle apporte. **N'additionnez pas ces chiffres :** le code partagé compterait plusieurs fois.

La CI échoue quand une entrée dépasse sa limite dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrée | Tout son contenu (gzip) | Limite |
| --- | ---: | ---: |
| `store` | 2,98 ko | 2,99 ko |
| `jods` | 4,28 ko | 4,28 ko |
| `jods/react` | 8,61 ko | 8,62 ko |
| `jods/preact` | 7,84 ko | 7,85 ko |
| `jods/element` | 2,57 ko | 2,70 ko |
| `jods/html` | 3,05 ko | 3,70 ko |
| `jods/html/hydrate` | 3,85 ko | 4,5 ko |
| `jods/h` | 424 o | 475 o |
| `jods/list` | 584 o | 600 o |
| `jods/history` | 3,74 ko | 3,75 ko |
| `jods/batch` | 1,51 ko | 1,60 ko |
| `jods/live` | 8,23 ko | 8,36 ko |
| `jods/live/server` | 7,25 ko | 7,39 ko |
| `jods/stream` | 3,13 ko | 3,20 ko |
| `jods/i18n` | 624 o | 700 o |
| `jods/diff` | 1,59 ko | 1,65 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 6.2.0, 2026-12-29). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
