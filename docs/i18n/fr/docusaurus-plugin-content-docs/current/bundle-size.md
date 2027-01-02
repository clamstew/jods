---
title: Taille du bundle
description: Ce que votre application paie pour jods, fonction par fonction, et la taille de chaque point d'entrée
---

# 🪶 Taille du bundle

## Combien paie mon application ? {#adds}

Un bundler ne prend que ce que vous importez. Commencez donc par `store`, puis ajoutez ce que vous utilisez :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `store` | **2,35 ko** | Votre état | `store` |
| `computed` | +409 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +831 o | Une copie simple du store | `json` |
| `jods/react` | +1,32 ko | React | `useJods` |
| `jods/preact` | +584 o | Preact | `useJods` |
| `jods/element` | +1,16 ko | Web Components | `JodsElement` |
| `jods/html` | +3,67 ko | Des templates HTML pour eux | `html` |
| `jods/history` | +2,10 ko | Annuler et voyager dans le temps | `history` |
| `jods/live` | +7,76 ko | Partager avec tout le monde, et enregistrer | `persist`, `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +192 o | Exécuter du code après un changement | `onUpdate` |
| `jods/diff` | +1,17 ko | Ce qui a changé entre deux états | `diff` |
| `jods/html/hydrate` | +4,70 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +286 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +705 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/batch` | +119 o | Quand il se termine, la page est à jour | `batch` |
| `jods/stream` | +1,60 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +832 o | Traductions | `i18n` |
| `jods/zod` | +26 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,51 ko |
| `store` + `jods/element` + `jods/h` | 3,77 ko |
| `store` + `jods/element` + `jods/html` | 7,13 ko |
| `store` + `jods/react` | 3,67 ko |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 16,81 ko |
| `store` + `jods/react` + `jods/live` + `jods/history` | 13,41 ko |

## Est-ce petit ? {#compared}

Tout dépend de la comparaison. Zustand, Valtio et Preact Signals sont plus petits que jods. Redux Toolkit est plus gros dans son usage habituel, avec `configureStore` et `createSlice`. `configureStore` seul fait 2,44 ko, moins que jods. Voir [les tailles côte à côte](./benchmarks#size).

Si la taille compte avant tout :

- Pour enregistrer une ou deux valeurs, `localStorage.setItem()` dans un `onUpdate()` est plus petit que `persist()` de `jods/live`.
- Utilisez `jods/h` au lieu de `jods/html` pour les Web Components. Vous gérez alors les éléments vous-même. Voir [Quand utiliser quoi](./guides/web-components#when-to-use-which).
- Pour un seul petit widget, vous n'avez peut-être pas besoin de jods. Voir [à la main](./guides/web-components#by-hand).

## Entrées complètes et limites {#whole-entries}

Cette partie s'adresse aux personnes qui travaillent sur jods. Elle montre chaque entrée avec tout son contenu, et le `store` qu'elle apporte. **N'additionnez pas ces chiffres :** le code partagé compterait plusieurs fois.

La CI échoue quand une entrée dépasse sa limite dans [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entrée | Tout son contenu (gzip) | Limite |
| --- | ---: | ---: |
| `store` | 2,35 ko | 2,36 ko |
| `jods` | 3,74 ko | 3,74 ko |
| `jods/react` | 4,96 ko | 4,99 ko |
| `jods/preact` | 4,32 ko | 4,33 ko |
| `jods/element` | 2,13 ko | 2,14 ko |
| `jods/html` | 3,82 ko | 3,83 ko |
| `jods/html/hydrate` | 4,88 ko | 4,88 ko |
| `jods/web` | 7,12 ko | 7,13 ko |
| `jods/h` | 424 o | 442 o |
| `jods/list` | 831 o | 840 o |
| `jods/history` | 3,04 ko | 3,05 ko |
| `jods/batch` | 855 o | 871 o |
| `jods/live` | 10,14 ko | 10,14 ko |
| `jods/live/server` | 8,94 ko | 8,95 ko |
| `jods/stream` | 2,54 ko | 2,58 ko |
| `jods/i18n` | 1,00 ko | 1020 o |
| `jods/diff` | 1,61 ko | 1,65 ko |
| `jods/zod` | 100 o | aucune |

`store` est l'import `{ store }` de `jods`. `jods` est toute l'entrée principale.

## Comment nous mesurons {#how}

Toutes les tailles de cette page viennent d'une seule mesure (jods 6.2.7, 2027-01-02). [size-limit](https://github.com/ai/size-limit) regroupe et minifie l'import avec esbuild, puis le compresse avec gzip. Il retire les 46 o d'un bundle vide, les mêmes pour chaque bibliothèque. Votre bundler peut donner des chiffres légèrement différents.

Pour mesurer à nouveau et écrire les nouveaux chiffres dans la documentation :

```bash
pnpm install
(cd docs && pnpm install) # contient Redux Toolkit, pour la comparaison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` indique seulement ce qui n'est plus à jour.
