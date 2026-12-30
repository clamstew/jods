---
title: Taille du bundle
description: Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée
---

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **1,88 ko** | Votre état | `store` |
| `computed` | +404 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +801 o | Une copie simple du store | `json` |
| `jods/react` | +1,17 ko | React | `useJods` |
| `jods/preact` | +517 o | Preact | `useJods` |
| `jods/element` | +1,18 ko | Web Components | `JodsElement` |
| `jods/html` | +2,93 ko | Des templates HTML pour eux | `html` |
| `jods/history` | +1,60 ko | Annuler et voyager dans le temps | `history` |
| `jods/persist` | +1,39 ko | Enregistrer sur cet appareil | `persist` |
| `jods/live` | +6,47 ko | Partager avec tout le monde, et enregistrer | `persist`, `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +189 o | Exécuter du code après un changement | `onUpdate` |
| `diff` | +1,16 ko | Ce qui a changé entre deux copies | `diff` |
| `jods/diff` | +1,19 ko | Le même `diff`, dans sa propre entrée | `diff` |
| `jods/html/hydrate` | +3,74 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +287 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +461 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/batch` | +108 o | Plusieurs écritures, une mise à jour | `batch` |
| `jods/stream` | +1,59 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +484 o | Traductions | `i18n` |
| `jods/zod` | +27 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,06 ko |
| `store` + `jods/element` + `jods/h` | 3,32 ko |
| `store` + `jods/element` + `jods/html` | 5,92 ko |
| `store` + `jods/react` | 3,04 ko |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 8,64 ko |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 13,79 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 5,92 ko |
| `store` + `jods/react` + `jods/live` + `jods/history` | 10,98 ko |

## Est-ce petit ? {#compared}

Tout dépend de la comparaison. Zustand, Valtio et Preact Signals sont plus petits que jods. Redux Toolkit est plus gros dans son usage habituel, avec `configureStore` et `createSlice`. `configureStore` seul fait 2,44 ko, moins que jods. Voir [les tailles côte à côte](./benchmarks#size).

Si la taille compte avant tout :

- Si un store n'est que pour cet appareil, prenez `persist()` de `jods/persist`. Celui de `jods/live` apporte ce qu'il faut pour partager. Pour enregistrer une ou deux valeurs, `localStorage.setItem()` dans un `onUpdate()` est plus petit.
- Utilisez `jods/h` au lieu de `jods/html` pour les Web Components. Vous gérez alors les éléments vous-même. Voir [Quand utiliser quoi](./guides/web-components#when-to-use-which).
- Pour un seul petit widget, vous n'avez peut-être pas besoin de jods. Voir [à la main](./guides/web-components#by-hand).

## Entrées complètes et limites {#whole-entries}

Cette partie s'adresse aux personnes qui travaillent sur jods. Elle montre chaque entrée avec tout son contenu, et le `store` qu'elle apporte. **N'additionnez pas ces chiffres :** le code partagé compterait plusieurs fois.

La CI échoue quand une entrée dépasse sa limite dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrée | Tout son contenu (gzip) | Limite |
| --- | ---: | ---: |
| `store` | 1,88 ko | 1,92 ko |
| `jods` | 3,22 ko | 3,29 ko |
| `jods/react` | 4,38 ko | 4,47 ko |
| `jods/preact` | 3,74 ko | 3,82 ko |
| `jods/element` | 2,14 ko | 2,14 ko |
| `jods/html` | 3,05 ko | 3,12 ko |
| `jods/html/hydrate` | 3,87 ko | 3,98 ko |
| `jods/web` | 5,91 ko | 5,99 ko |
| `jods/h` | 424 o | 442 o |
| `jods/list` | 584 o | 600 o |
| `jods/history` | 2,61 ko | 2,65 ko |
| `jods/batch` | 849 o | 871 o |
| `jods/persist` | 3,29 ko | 3,35 ko |
| `jods/live` | 8,39 ko | 8,52 ko |
| `jods/live/server` | 7,44 ko | 7,56 ko |
| `jods/stream` | 2,53 ko | 2,58 ko |
| `jods/i18n` | 624 o | 645 o |
| `jods/diff` | 1,75 ko | 1,76 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 6.2.2, 2026-12-30). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
