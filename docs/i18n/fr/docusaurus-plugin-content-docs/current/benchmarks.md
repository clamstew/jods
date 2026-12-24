---
sidebar_position: 3
---

# Benchmarks

Quelle est la vitesse de jods à côté de Preact, Lit, Valtio et Zustand ?

- **Sur la page,** jods dessine 1 000 lignes à peu près aussi vite que Preact. Les petits changements prennent quelques millisecondes de plus.
- **Dans le store,** jods est bien plus rapide que Valtio pour créer des stores et pour les copier. Valtio est plus rapide pour les changements simples.
- **Zustand et Preact signals** sont encore plus rapides pour les changements simples. Ils en font moins : ils ne suivent pas ce que vous changez dans un objet.
- **En taille,** jods est plus gros que tous les autres, sauf Redux Toolkit. [Voir plus bas](#size).

La plupart des apps ne remarquent jamais ces différences. Un écran affiche une nouvelle image toutes les 16,7 ms, et les petits changements ci-dessous prennent moins de la moitié avec chaque bibliothèque.

## Sur la page {#page}

Le même tableau de 1 000 lignes, dans Chrome. Millisecondes entre le changement et le moment où le navigateur a tout placé. **Moins, c'est mieux.**

|  | jods | Preact | Lit | Preact + signals | jods, un élément par ligne | À la main |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes | 37 | 37 | 40 | 37 | 50 | 33 |
| En ajouter 1 000 | 69 | 49 | 55 | 70 | 70 | 54 |
| Changer le texte d’une ligne | 6,3 | 4,7 | 3,2 | 2,5 | 3,5 | 2,6 |
| Changer une ligne sur dix | 23 | 15 | 19 | 17 | 19 | 17 |
| Sélectionner une ligne | 3,1 | 2,4 | 1,9 | 6,2 | 3,2 | 0,3 |
| Échanger les lignes 2 et 999 | 7,3 | 5,0 | 5,4 | 4,4 | 6,7 | 3,3 |
| Inverser l’ordre | 42 | 35 | 35 | 48 | 47 | 47 |
| Retirer une ligne | 7,2 | 4,8 | 5,3 | 3,7 | 6,2 | 3,4 |

« À la main » n'utilise aucune bibliothèque, seulement `document.createElement` et compagnie. C'est le minimum possible.

**Là où jods est plus lent :** ajouter des lignes à une longue liste prend environ 40 % de plus qu'avec Preact, et un petit changement prend 1 à 3 ms de plus.

**Un élément par ligne** aide quand des lignes isolées changent souvent : seule cette ligne est redessinée. En échange, créer les lignes prend plus de temps.

## Dans le store {#store}

Seulement l'état, sans page, dans Node. Nombre de fois par seconde. **Plus, c'est mieux.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Créer un store | 210 000 | 2 400 | **300 000** | 270 000 |
| Changer une valeur | 1,9 M | 2,8 M | 6,0 M | **9,4 M** |
| Changer une valeur à quatre niveaux | 1,2 M | 1,5 M | 4,5 M | **6,6 M** |
| Changer une valeur 1 000 fois dans un batch | 4 500 | 2 700 | 5 900 | **30 000** |
| Changer une valeur et copier le store | **970 000** | 220 000 | 35 000 | 45 000 |
| Changer une valeur et lire une valeur calculée | 1,7 M | 540 000 | – | **18 M** |
| Changer une valeur avec 100 abonnés | 1,1 M | 260 000 | **7,4 M** | 280 000 |

- **Valtio** est le plus proche parent : dans les deux, vous changez les valeurs directement, même en profondeur.
- **Zustand et Preact signals** gardent ici des objets simples. Vous remplacez ce qui a changé et copiez chaque niveau au passage. Preact signals peut aussi avoir un signal par valeur, ce qui serait encore plus rapide.
- **Copier**, c'est `json()` dans jods et `snapshot()` dans Valtio. Les deux autres n'ont rien de tel et utilisent donc `structuredClone()`.
- **Les valeurs calculées** de Valtio viennent de son paquet supplémentaire `valtio-reactive`. Zustand n'en a pas.
- **Les abonnés** sont prévenus tout de suite dans chaque bibliothèque. Dans le test du batch, Valtio les prévient une fois à la fin, ce qui est son comportement normal. Zustand n'a pas de batch et les prévient 1 000 fois.

## jods au fil du temps {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Dessiner 1 000 lignes (ms) | 57 | 39 | 37 |
| Changer le texte d’une ligne (ms) | 7,3 | 5,4 | 6,3 |
| Échanger les lignes 2 et 999 (ms) | 7,3 | 37 | 7,3 |
| Retirer une ligne (ms) | 21 | 6,5 | 7,2 |
| Créer un store (par seconde) | 180 000 | 200 000 | 210 000 |
| Changer une valeur (par seconde) | 1,1 M | 1,7 M | 1,9 M |
| Changer une valeur à quatre niveaux (par seconde) | 570 000 | 880 000 | 1,2 M |
| Changer une valeur et copier le store (par seconde) | 1,2 M | 670 000 | 970 000 |
| Changer une valeur et lire une valeur calculée (par seconde) | 2,0 M | 1,4 M | 1,7 M |

La 4.0 dessine 1 000 lignes et retire une ligne plus vite, mais échangeait des lignes plus lentement. La 4.3.1 l'a corrigé. Les changements dans le store sont plus rapides à chaque version.

## Taille {#size}

Ce que vous importez pour créer un store de la façon habituelle (2026-12-24), minifié et compressé avec [size-limit](https://github.com/ai/size-limit). Pour Redux Toolkit, c'est `configureStore` avec `createSlice`. `node scripts/sizes/write.mjs` mesure à nouveau et met ce tableau à jour.

| Bibliothèque | Version | Import | Gzip |
| --- | --- | --- | ---: |
| jods | 4.4.0 | `{ store }` | 4,95 ko |
| valtio | 2.3.2 | `{ proxy }` | 964 o |
| zustand | 5.1.0 | `{ createStore }` | 209 o |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 ko |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 ko |

**À retenir :** jods est plus gros que Zustand, Valtio et Preact Signals, et plus petit que Redux Toolkit dans son usage habituel. `configureStore` seul fait 2,44 ko, moins que jods. L'essentiel de `store` est le code qui suit les objets et tableaux imbriqués, et ne prévient que les lecteurs de ce qui a changé. Valtio suit aussi les objets imbriqués, avec beaucoup moins de code.

[Taille du bundle](./bundle-size) montre ce que chaque fonction de jods ajoute.

## Comment nous avons mesuré {#method}

| | |
| --- | --- |
| Date | 2026-12-24 |
| Versions | jods `4.4.0`, Preact `11.3.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | Un serveur cloud avec 4 cœurs à 2,3 GHz |
| Logiciels | Node 22.24.0, Chrome 159 |

- Chaque nombre est la valeur centrale de 7 tours, chacun dans un autre ordre. Après chaque changement sur la page, un contrôle vérifie que le résultat est correct.
- Tout vient de npm, dans la version que les gens installent.
- Les nombres varient d'un tour à l'autre. Considérez comme égales les différences de moins d'un tiers. Les valeurs les plus basses et les plus hautes sont dans [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- Nous avons écrit ces tests nous-mêmes. Si l'un d'eux est injuste envers une bibliothèque, [dites-le-nous](https://github.com/clamstew/jods/issues).

Lancez-les vous-même, en 7 minutes environ :

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

Pour savoir à quoi sert le mieux chaque bibliothèque, voir la [Comparaison](./comparison).
