---
sidebar_position: 3
---

# Benchmarks

Quelle est la vitesse de jods à côté de Preact, Lit, Valtio et Zustand ?

- **Sur la page,** jods dessine 1 000 lignes en 33 ms, Preact en 39 ms et Lit en 42 ms. Les tours d'une même bibliothèque diffèrent de plus que cela. Pour les petits changements, jods prend au plus 1,1 ms de plus que le plus rapide des autres. Quand une ligne sur dix change, il prend 3 ms de plus, et 8 ms de plus pour ajouter 1 000 lignes.
- **Dans le store,** jods est 3,7 fois plus rapide que Valtio pour copier et pour les valeurs calculées, et à peu près aussi rapide pour les changements simples. Valtio est 1,4 fois plus rapide pour les changements en profondeur. Avec 100 abonnés sur un store, jods est le plus lent des quatre, et Valtio est 6 fois plus rapide. Preact signals est le plus rapide pour les valeurs calculées, 13 fois plus que jods, et dans un batch, 6 fois plus.
- **Zustand et Preact signals** sont encore plus rapides pour les changements simples. Ils en font moins : ils ne suivent pas ce que vous changez dans un objet.
- **En taille et en mémoire,** le tableau ci-dessous demande 7,48 ko de code avec jods. Preact et signals demandent 8,6 ko. Preact seul demande 5,8 ko et Lit 7,1 ko. Quand il est ouvert, jods et Lit sont les bibliothèques qui prennent le moins de mémoire.

Vous ne verrez pas la plupart de ces différences. Un écran affiche une nouvelle image toutes les 16,7 ms. Changer, sélectionner, échanger ou retirer une ligne prend moins de la moitié avec chaque bibliothèque.

## Sur la page {#page}

Le même tableau de 1 000 lignes, dans Chrome. Millisecondes entre le changement et le moment où le navigateur a tout placé. **Moins, c'est mieux.**

|  | jods | Preact | Preact, lignes avec `memo` | Preact avec signals | Lit | jods, un élément par ligne | À la main |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes | 33 | 39 | 39 | 43 | 42 | 42 | 40 |
| En ajouter 1 000 | 59 | 51 | 51 | 52 | 60 | 56 | 51 |
| Changer le texte d’une ligne | 3,9 | 4,6 | 3,5 | 2,9 | 3,1 | 3,0 | 2,8 |
| Changer une ligne sur dix | 19 | 19 | 20 | 20 | 16 | 16 | 19 |
| Sélectionner une ligne | 1,3 | 2,8 | 1,0 | 1,0 | 2,0 | 1,2 | 0,3 |
| Échanger les lignes 2 et 999 | 5,2 | 5,4 | 4,7 | 5,1 | 5,5 | 4,9 | 3,8 |
| Inverser l’ordre | 34 | 43 | 40 | 36 | 45 | 41 | 39 |
| Retirer une ligne | 4,9 | 5,2 | 3,9 | 3,8 | 5,7 | 4,4 | 3,7 |
| Mémoire JavaScript avec 1 000 lignes | 0,8 Mo | 1,3 Mo | 1,9 Mo | 4,1 Mo | 0,8 Mo | 1,3 Mo | 0,3 Mo |
| Code à charger, avec gzip | 7,48 ko | 5,8 ko | 7,3 ko | 8,6 ko | 7,1 ko | 7,53 ko | 0,6 ko |

« À la main » n'utilise aucune bibliothèque, seulement ce que le navigateur propose.

**Là où d'autres sont plus rapides :** quand une ligne change, jods exécute à nouveau le code de toutes les lignes et n'écrit que ce qui a changé. Preact tout simple fait de même. Avec `memo` ou les signals, Preact n'exécute que la ligne qui a changé, ou même moins. Lit parcourt aussi toutes les lignes, mais plus vite.

**Un élément par ligne** fait cela dans jods. Changer une ligne est un peu plus rapide, mais dessiner 1 000 lignes prend 29 % de plus, et demande plus de mémoire.

## Dans le store {#store}

Seulement l'état, sans page, dans Node. Nombre de fois par seconde. **Plus, c'est mieux.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Créer un store | 230 000 | 2 700 | **340 000** | **370 000** |
| Créer un store et lire tout son contenu | 8 700 | 2 300 | 110 000 | **160 000** |
| Changer une valeur | 2,7 M | 2,7 M | 5,9 M | **11 M** |
| Changer une valeur à quatre niveaux | 1,1 M | 1,6 M | **4,6 M** | **4,7 M** |
| Changer une valeur 1 000 fois dans un batch | 5 200 | 2 900 | 6 200 | **31 000** |
| Changer une valeur et copier le store | **740 000** | 200 000 | - | - |
| Changer une valeur et lire une valeur calculée | 1,9 M | 520 000 | - | **26 M** |
| Changer une valeur avec 100 abonnés | 50 000 | 300 000 | **950 000** | 260 000 |

- **Valtio** est le plus proche parent : dans les deux, vous changez les valeurs directement, même en profondeur.
- **Zustand et Preact signals** gardent ici des objets simples. Vous remplacez ce qui a changé et copiez chaque niveau au passage. Preact signals peut aussi avoir un signal par valeur, ce qui serait encore plus rapide.
- **Créer :** jods prépare les valeurs intérieures à leur première lecture, et Valtio les prépare toutes d'un coup. La deuxième ligne est donc la plus juste. Là, Zustand et Preact signals sont 13 à 18 fois plus rapides que jods.
- **Copier**, c'est `json()` dans jods et `snapshot()` dans Valtio. Les deux autres n'en ont pas besoin : leur état est remplacé, jamais modifié, c'est donc déjà une copie.
- **Les valeurs calculées** de Valtio viennent de son paquet supplémentaire `valtio-reactive`. Zustand n'en a pas.
- **Les abonnés** sont prévenus tout de suite dans chaque bibliothèque. Pour Valtio, il a fallu le demander : normalement, il les prévient un instant plus tard, une fois pour tous les changements. Le test du batch utilise cette façon normale. Zustand n'a pas de batch et les prévient 1 000 fois.
- **Avec 100 abonnés,** Zustand, Valtio et Preact signals sont beaucoup plus rapides. jods en fait plus à chaque appel : il note à nouveau ce que lit chaque abonné, pour n'appeler ensuite que ceux qu'un changement concerne. Valtio et Zustand appellent seulement chaque fonction, et Preact signals note seulement que le signal a été lu. Un changement avec 100 abonnés prend environ 0,02 ms avec jods.

## jods au fil du temps {#versions}

| | 3.4 | 4.0 | 4.10 | 5.0 |
| --- | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes (ms) | 57 | 41 | 43 | 33 |
| En ajouter 1 000 (ms) | 72 | 60 | 58 | 59 |
| Changer le texte d’une ligne (ms) | 7,3 | 5,7 | 5,3 | 3,9 |
| Sélectionner une ligne (ms) | 3,6 | 2,8 | 3,2 | 1,3 |
| Échanger les lignes 2 et 999 (ms) | 6,6 | 41 | 6,2 | 5,2 |
| Inverser l’ordre (ms) | 31 | 36 | 38 | 34 |
| Retirer une ligne (ms) | 23 | 6,1 | 6,8 | 4,9 |
| Mémoire JavaScript avec 1 000 lignes | 2,2 Mo | 2,3 Mo | 2,3 Mo | 0,8 Mo |
| Créer un store (par seconde) | 220 000 | 170 000 | 270 000 | 230 000 |
| Créer un store et lire tout son contenu (par seconde) | 10 000 | 5 900 | 7 800 | 8 700 |
| Changer une valeur (par seconde) | 1,2 M | 1,9 M | 2,0 M | 2,7 M |
| Changer une valeur à quatre niveaux (par seconde) | 530 000 | 1,1 M | 1,1 M | 1,1 M |
| Changer une valeur 1 000 fois dans un batch (par seconde) | 4 300 | 6 200 | 6 800 | 5 200 |
| Changer une valeur et copier le store (par seconde) | 1,2 M | 860 000 | 930 000 | 740 000 |
| Changer une valeur et lire une valeur calculée (par seconde) | 2,1 M | 1,4 M | 1,8 M | 1,9 M |
| Changer une valeur avec 100 abonnés (par seconde) | 22 000 | 21 000 | 27 000 | 50 000 |

**La version 5 a un nouveau cœur.** Par rapport à la 4.10, elle sélectionne une ligne en moins de la moitié du temps, prend environ un tiers de la mémoire JavaScript, et est presque deux fois plus rapide avec 100 abonnés. Dessiner 1 000 lignes, en changer une et en retirer une a pris environ un quart de temps en moins, et les changements simples sont 1,4 fois plus rapides.

**Plus lent qu'en 4.10 :** changer une valeur et copier le store, de 21 %, et 1 000 changements dans un batch, de 24 %. Mesuré seul, chacun dans son propre processus, c'était plus : copier allait environ deux fois moins vite, et le batch était plus lent d'environ un tiers. Créer un store a pris 13 % de temps en plus, ce qui peut être un hasard. Copier était le plus rapide en 3.4.

Prenez ces écarts comme une tendance, les bons comme les mauvais. Les tours d'une même version diffèrent tellement que certains ressemblent à ceux de l'autre version. Seulement pour sélectionner une ligne, chaque tour de la version 5 a été plus rapide que chacun de la 4.10.

Échanger des lignes était lent en 4.0, et la 4.3.1 l'a corrigé.

En 3.4, échanger des lignes et inverser l'ordre changeait seulement le texte dans les lignes. Depuis la 4.0, ce sont les lignes elles-mêmes qui se déplacent. Ces deux lignes du tableau ne comparent donc pas le même travail.

## Taille {#size}

Ce que vous importez pour créer un store de la façon habituelle (2027-01-01), minifié et compressé avec [size-limit](https://github.com/ai/size-limit). Pour Redux Toolkit, c'est `configureStore` avec `createSlice`. `node scripts/sizes/write.mjs` mesure à nouveau et met ce tableau à jour.

| Bibliothèque | Version | Import | Gzip |
| --- | --- | --- | ---: |
| jods | 6.2.7 | `{ store }` | 2,35 ko |
| valtio | 2.3.2 | `{ proxy }` | 964 o |
| zustand | 5.1.0 | `{ createStore }` | 209 o |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 ko |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 ko |

**À retenir :** jods est plus gros que Zustand, Valtio et Preact Signals, et plus petit que Redux Toolkit dans son usage habituel. `configureStore` seul fait 2,44 ko, moins que jods. L'essentiel de `store` est le code qui suit les objets et tableaux imbriqués, et ne prévient que les lecteurs de ce qui a changé. Valtio suit aussi les objets imbriqués, avec beaucoup moins de code.

[Taille du bundle](./bundle-size) montre ce que chaque fonction de jods ajoute.

## Comment nous avons mesuré {#method}

| | |
| --- | --- |
| Date | 2026-12-25 pour les vitesses. 2027-01-01 pour les tailles de code de la 7.0 |
| Versions | jods `5.0.1`, `4.10.0`, `4.0.1` et `3.4.0` pour les vitesses. La compilation 7.0 de cette branche pour les tailles de code. Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.1`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | Un serveur cloud avec 4 cœurs à 2,3 GHz |
| Logiciels | Node 22.24.0, Chrome 159 |

- Chaque nombre est la valeur centrale de 15 tours, chacun dans un autre ordre. Après chaque changement sur la page, un contrôle vérifie que le résultat est correct.
- Tout vient de npm, dans la version que les gens installent. Seul Valtio reste en 2.x : npm donne déjà une alpha de la version 3, et `valtio-reactive` ne fonctionne pas avec elle.
- Les nombres varient d'un tour à l'autre : la valeur la plus haute est souvent presque le double de la plus basse. Considérez comme égales les différences de moins d'un tiers. La machine n'est pas toujours aussi calme : ne comparez donc pas ces nombres avec une ancienne version de cette page. Les valeurs les plus basses et les plus hautes sont dans [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- La mémoire est ce que JavaScript garde après un nettoyage, sans les éléments de la page. Ceux-ci prennent environ 8 Mo avec chaque bibliothèque.
- La ligne avec 100 abonnés était fausse jusqu'au 25 décembre 2026. Notre test ajoutait 100 fois la même fonction, et jods 4 et Zustand ne gardent une fonction qu'une seule fois, ils avaient donc beaucoup moins à faire. Maintenant, chaque bibliothèque reçoit 100 fonctions différentes.
- Nous avons écrit ces tests nous-mêmes. Si l'un d'eux est injuste envers une bibliothèque, [dites-le-nous](https://github.com/clamstew/jods/issues).

Lancez-les vous-même, en 20 minutes environ. Il vous faut Google Chrome, ou mettez dans `CHROME` le chemin d'un Chromium :

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 15
```

Pour savoir à quoi sert le mieux chaque bibliothèque, voir la [Comparaison](./comparison).
