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
| `computed` | +408 o | Des valeurs qui suivent d'autres valeurs | `computed` |
| `json` | +830 o | Une copie simple du store | `json` |
| `jods/react` | +1,32 ko | React | `useJods` |
| `jods/preact` | +586 o | Preact | `useJods` |
| `jods/element` | +1,16 ko | Web Components | `JodsElement` |
| `jods/html` | +3,51 ko | Des templates HTML pour eux | `html` |
| `jods/history` | +2,15 ko | Annuler et voyager dans le temps | `history` |
| `jods/persist` | +1,87 ko | Enregistrer sur cet appareil | `persist` |
| `jods/live` | +7,12 ko | Partager avec tout le monde, et enregistrer | `persist`, `sync` |

Votre framework et Zod ne sont pas comptés, car votre application les a déjà.

Tout le reste :

| Fonction | Ajoute (gzip) | Pour | Vous importez |
| --- | ---: | --- | --- |
| `onUpdate` | +182 o | Exécuter du code après un changement | `onUpdate` |
| `jods/diff` | +1,18 ko | Ce qui a changé entre deux états | `diff` |
| `jods/html/hydrate` | +4,60 ko | Adopter le HTML serveur correspondant | `html` |
| `jods/h` | +286 o | Une façon plus petite de créer des éléments | `h` |
| `jods/list` | +454 o | Des listes qui gardent leurs lignes | `reconcileList` |
| `jods/batch` | +120 o | Quand il se termine, la page est à jour | `batch` |
| `jods/stream` | +1,61 ko | Les événements d'un serveur vers un store | `stream` |
| `jods/i18n` | +481 o | Traductions | `i18n` |
| `jods/zod` | +27 o | Un nom court pour Zod | `j` |

`computed`, `json` et `onUpdate` viennent de `jods`, comme `store`. `diff` vient de `jods/diff`.

## Quelques applications complètes {#apps}

Les fonctions partagent du code : ensemble, elles peuvent coûter un peu moins que la somme.

| Votre application utilise | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3,51 ko |
| `store` + `jods/element` + `jods/h` | 3,77 ko |
| `store` + `jods/element` + `jods/html` | 6,97 ko |
| `store` + `jods/react` | 3,67 ko |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 10,72 ko |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 16,04 ko |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 7,50 ko |
| `store` + `jods/react` + `jods/live` + `jods/history` | 12,81 ko |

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
| `store` | 2,35 ko | 2,36 ko |
| `jods` | 3,74 ko | 3,74 ko |
| `jods/react` | 4,98 ko | 4,99 ko |
| `jods/preact` | 4,32 ko | 4,33 ko |
| `jods/element` | 2,13 ko | 2,14 ko |
| `jods/html` | 3,65 ko | 3,66 ko |
| `jods/html/hydrate` | 4,77 ko | 4,44 ko |
| `jods/web` | 6,97 ko | 6,97 ko |
| `jods/h` | 424 o | 442 o |
| `jods/list` | 584 o | 600 o |
| `jods/history` | 3,21 ko | 3,21 ko |
| `jods/batch` | 856 o | 871 o |
| `jods/persist` | 4,25 ko | 4,26 ko |
| `jods/live` | 9,51 ko | 9,51 ko |
| `jods/live/server` | 8,88 ko | 8,88 ko |
| `jods/stream` | 2,55 ko | 2,58 ko |
| `jods/i18n` | 624 o | 645 o |
| `jods/diff` | 1,61 ko | 1,65 ko |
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
