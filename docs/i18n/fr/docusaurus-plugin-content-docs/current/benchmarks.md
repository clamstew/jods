---
sidebar_position: 3
---

# Benchmarks

Quelle est la vitesse de jods à côté de Preact, Lit, Valtio et Zustand ?

- **Sur la page,** jods dessine 1 000 lignes en 36 ms, Preact en 37 ms et Lit en 36 ms. À la main, cela prend 34 ms. Pour les petits changements, jods prend au plus 0.9 ms de plus que le plus rapide des autres. Quand une ligne sur dix change, il prend 1 ms de plus, et 2 ms de plus pour ajouter 1 000 lignes. Inverser l'ordre prend 38 ms avec jods, et 36 ms avec Preact `memo`, Preact signals et Lit.
- **Dans le store,** mesuré le 2027-01-01 face à jods 6.2.6, la 7.0 est plus rapide pour créer un store, pour un batch, pour copier, pour les valeurs calculées et avec 100 abonnés. Créer un store et lire tout son contenu est à peu près pareil dans les deux versions, dans le bruit d'une exécution à l'autre. Elle est plus lente pour un changement simple et pour un changement en profondeur dans `bench/store.mjs` : de 3,06 millions à 2,49 millions, et de 1,38 million à 1,23 million. Dans une exécution séparée de `pnpm bench:runtime`, un changement superficiel est passé de 1,31 million à 1,44 million, un changement en profondeur de 727 000 à 770 000, et la diffusion de 66 000 à 213 000. `store()` est passé de 150 000 à 148 000. Les colonnes Valtio, Zustand et Preact signals du tableau du store restent la mesure précédente.
- **Zustand et Preact signals** sont encore plus rapides pour les changements simples. Ils en font moins : ils ne suivent pas ce que vous changez dans un objet.
- **En taille et en mémoire,** le tableau ci-dessous demande 7.48 kB de code avec jods. Preact et signals demandent 8.56 kB. Preact seul demande 5.84 kB et Lit 7.07 kB. Quand il est ouvert, jods prend 0.7 MB et Lit 0.8 MB, le moins de mémoire des bibliothèques.

Vous ne verrez pas la plupart de ces différences. Un écran affiche une nouvelle image toutes les 16,7 ms. Changer, sélectionner, échanger ou retirer une ligne prend moins de la moitié avec chaque bibliothèque.

## Sur la page {#page}

Le même tableau de 1 000 lignes, dans Chrome. Millisecondes entre le changement et le moment où le navigateur a tout placé. **Moins, c'est mieux.**

Mesuré le 2027-01-01 avec `bench/run.mjs` sur `claude/seven` à `e579cf771`, dans Chrome 157.0.8103.78, sous Linux x64 avec 8 vCPU, Node 24.24.0. Cette exécution a utilisé 2 fois 7 tours, pas 15. Les nombres sont les médianes.

|  | jods | Preact | Preact, lignes avec `memo` | Preact avec signals | Lit | jods, un élément par ligne | À la main |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes | 36 | 37 | 39 | 40 | 36 | 40 | 34 |
| En ajouter 1 000 | 53 | 52 | 51 | 54 | 56 | 65 | 49 |
| Changer le texte d’une ligne | 2.6 | 3.4 | 2.3 | 1.7 | 2.1 | 2.0 | 2.0 |
| Changer une ligne sur dix | 14 | 13 | 13 | 13 | 13 | 13 | 12 |
| Sélectionner une ligne | 0.9 | 2.0 | 0.6 | 0.5 | 0.9 | 0.7 | 0.2 |
| Échanger les lignes 2 et 999 | 3.2 | 4.0 | 3.1 | 3.6 | 3.7 | 3.0 | 2.7 |
| Inverser l’ordre | 38 | 37 | 36 | 36 | 36 | 39 | 38 |
| Retirer une ligne | 3.2 | 3.8 | 2.9 | 3.1 | 4.1 | 3.5 | 2.6 |
| Mémoire JavaScript avec 1 000 lignes | 0.7 MB | 1.3 MB | 1.9 MB | 4.0 MB | 0.8 MB | 1.2 MB | 0.2 MB |
| Code à charger, avec gzip | 7.48 kB | 5.84 kB | 7.26 kB | 8.56 kB | 7.07 kB | 7.53 kB | 571 B |

« À la main » n'utilise aucune bibliothèque, seulement ce que le navigateur propose.

**Là où d'autres sont plus rapides :** quand une ligne change, jods exécute à nouveau le code de toutes les lignes et n'écrit que ce qui a changé. Preact tout simple fait de même. Avec `memo` ou les signals, Preact n'exécute que la ligne qui a changé, ou même moins. Lit parcourt aussi toutes les lignes, mais plus vite. jods est aussi plus lent quand une ligne sur dix change, quand 1 000 lignes sont ajoutées, et quand l'ordre est inversé.

**Un élément par ligne** fait cela dans jods. Changer une ligne prend 2.0 ms au lieu de 2.6 ms. Dessiner 1 000 lignes prend 40 ms au lieu de 36 ms, en ajouter 1 000 prend 65 ms au lieu de 53 ms, et demande plus de mémoire.

## Exécution des Web Components {#web-components}

La même liste dans 9 bibliothèques, mesurée avec un runner Web Components qui n'est pas encore dans le dépôt. Millisecondes. **Moins, c'est mieux.**

Mesuré le 2027-01-01 sur `claude/seven` à `e579cf771`, dans Chrome 157.0.8103.78 sans fenêtre, sous Linux x64 avec 8 vCPU, Node 24.24.0. 11 tours intercalés, 3 tours de chauffe, médiane. Les valeurs viennent de la plus calme des 2 exécutions. Lit `3.3.3`, FAST `3.1.4`, Stencil `4.45.8`, Lume Element `0.17.1`, Hybrids `9.2.3`, Atomico `2.2.0`, Web Component Base `6.2.1`.

La mise en page pose un plancher d'environ 8.8 ms sous chaque bibliothèque quand 1 000 lignes sont mises à jour.

| Bibliothèque | Créer 1 000 | Mettre à jour 1 000 | Échanger | Vider | Mettre à jour une ligne | Retirer une ligne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| jods (`jods/html`) | 16.7 | 9.9 | 2.5 | 1.6 | 2.1 | 2.1 |
| jods (`jods/h`) | 17.6 | 11.4 | 2.5 | 1.5 | 2.3 | 2.8 |
| Lit 3.3.3 | 17.3 | 9.4 | 2.1 | 2.5 | 1.6 | 1.9 |
| FAST 3.1.4 | 18.7 | 8.9 | 1.8 | 2.9 | 1.9 | 5.7 |
| Stencil 4.45.8 | 17.0 | 9.1 | 2.2 | 1.9 | 2.2 | 2.9 |
| Lume Element 0.17.1 | 18.9 | 9.5 | 1.5 | 1.7 | 1.4 | 5.9 |
| Hybrids 9.2.3 | 19.7 | 8.9 | 18.4 | 2.0 | 2.4 | 2.9 |
| Atomico 2.2.0 | 19.8 | 13.5 | 3.6 | 1.9 | 2.9 | 3.4 |
| Web Component Base 6.2.1 | 22.4 | 14.0 | 6.5 | 2.3 | 6.4 | 13.5 |

jods/html est le plus rapide pour créer les lignes, et jods est le plus rapide pour vider (jods/h 1.5 ms, jods/html 1.6 ms), tout près des premiers pour retirer une ligne, et environ 0.5 à 1 ms plus lent sur les mises à jour complètes et les échanges. Créer : jods/html est le plus rapide à 16.7 ms, devant Stencil (17.0) et Lit (17.3). Vider : jods gagne. jods/h prend 1.5 ms et jods/html 1.6 ms, les plus rapides des 9. Lume vient ensuite à 1.7, puis Stencil 1.9 et Lit 2.5.

Retirer une ligne : jods/html prend 2.1 ms, juste derrière Lit (1.9). Il est devant Stencil et Hybrids (2.9), FAST (5.7) et Lume (5.9). Mettre à jour une ligne : jods prend 2.1 ms. C'est plus lent que Lume (1.4), Lit (1.6) et FAST (1.9), mais plus rapide que Stencil (2.2) et Hybrids (2.4). Mettre à jour 1 000 : jods prend 9.9 ms, contre FAST et Hybrids 8.9, Stencil 9.1, Lit 9.4 et Lume 9.5. Les écarts tiennent dans environ 1 ms, au-dessus du plancher de mise en page de 8.8 ms. Échanger : jods prend 2.5 ms, derrière Lume (1.5), FAST (1.8), Lit (2.1) et Stencil (2.2). Hybrids prend 18.4 ms. `jods/h` est plus lent que `jods/html` pour créer, pour mettre à jour 1 000 lignes, pour mettre à jour une ligne et pour retirer une ligne.

Cette exécution n'a pas mesuré Firefox, WebKit, la vitesse du store, ni la taille de ces paquets. Le tableau de la page ci-dessus est un autre test.

## Dans le store {#store}

Seulement l'état, sans page, dans Node. Nombre de fois par seconde. **Plus, c'est mieux.**

Mesuré le 2027-01-01 avec `bench/store.mjs` adapté à la 7.0, sur `claude/seven` à `ac1f113da` plus `2a8b56923`, `27d2e7e01` et `e8d079af3`, face à jods 6.2.6. Node 24.24.0, Linux x64. Les nombres sont la médiane des opérations par seconde sur 7 tours intercalés.

|  | 6.2.6 | 7.0 |
| --- | ---: | ---: |
| Créer un store | 146 000 | 152 000 |
| Créer un store et lire tout son contenu | 5 636 | 5 468 |
| Changer une valeur | 3,06 M | 2,49 M |
| Changer une valeur à quatre niveaux | 1,38 M | 1,23 M |
| Changer une valeur 1 000 fois dans un batch | 5 600 | 7 400 |
| Changer une valeur et copier le store | 407 000 | 586 000 |
| Changer une valeur et lire une valeur calculée | 1,45 M | 2,23 M |
| Changer une valeur avec 100 abonnés | 81 000 | 237 000 |

La 7.0 est plus rapide pour créer un store, pour un batch, pour copier, pour les valeurs calculées et avec 100 abonnés. Créer un store et lire tout son contenu est à peu près pareil dans les deux versions, dans le bruit d'une exécution à l'autre. Elle est plus lente pour un changement simple et pour un changement en profondeur dans ce micro-banc. Une exécution séparée de `pnpm bench:runtime` : un changement superficiel est passé de 1,31 M à 1,44 M, un changement en profondeur de 727 000 à 770 000, la diffusion de 66 000 à 213 000, et `store()` de 150 000 à 148 000. Les changements du banc runtime sont donc au même niveau ou plus rapides, et `store()` est un peu plus lent.

Le tableau ci-dessous garde la comparaison précédente avec d'autres bibliothèques. Seule la colonne jods est mise à jour, et seulement là où cette exécution a un nombre de la 7.0. Les nombres de Valtio, Zustand et Preact signals restent la mesure précédente : ne lisez donc pas un gagnant dans une ligne qui mélange les deux.

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Créer un store | 152 000 | 2 700 | 340 000 | 370 000 |
| Créer un store et lire tout son contenu | 5 468 | 2 300 | 110 000 | 160 000 |
| Changer une valeur | 2,49 M | 2,7 M | 5,9 M | 11 M |
| Changer une valeur à quatre niveaux | 1,23 M | 1,6 M | 4,6 M | 4,7 M |
| Changer une valeur 1 000 fois dans un batch | 7 400 | 2 900 | 6 200 | 31 000 |
| Changer une valeur et copier le store | 586 000 | 200 000 | - | - |
| Changer une valeur et lire une valeur calculée | 2,23 M | 520 000 | - | 26 M |
| Changer une valeur avec 100 abonnés | 237 000 | 300 000 | 950 000 | 260 000 |

- **Valtio** est le plus proche parent : dans les deux, vous changez les valeurs directement, même en profondeur.
- **Zustand et Preact signals** gardent ici des objets simples. Vous remplacez ce qui a changé et copiez chaque niveau au passage. Preact signals peut aussi avoir un signal par valeur, ce qui serait encore plus rapide.
- **Créer :** jods prépare les valeurs intérieures au premier usage du store, et Valtio les prépare toutes d'un coup. Créer un store et lire tout son contenu est à peu près pareil en 6.2.6 et en 7.0, dans le bruit d'une exécution à l'autre. Les nombres de Valtio, Zustand et Preact signals sur cette ligne restent la mesure précédente.
- **Copier**, c'est `json()` dans jods et `snapshot()` dans Valtio. Les deux autres n'en ont pas besoin : leur état est remplacé, jamais modifié, c'est donc déjà une copie.
- **Les valeurs calculées** de Valtio viennent de son paquet supplémentaire `valtio-reactive`. Zustand n'en a pas.
- **Les abonnés** sont prévenus tout de suite dans chaque bibliothèque. Pour Valtio, il a fallu le demander : normalement, il les prévient un instant plus tard, une fois pour tous les changements. Le test du batch utilise cette façon normale. Zustand n'a pas de batch et les prévient 1 000 fois.
- **Avec 100 abonnés,** l'exécution de la 7.0 donne 237 000, contre 81 000 pour la 6.2.6 dans la même exécution. Les nombres des autres bibliothèques sur cette ligne sont la mesure précédente. jods en fait plus à chaque appel : il note à nouveau ce que lit chaque abonné, pour n'appeler ensuite que ceux qu'un changement concerne. Valtio et Zustand appellent seulement chaque fonction, et Preact signals note seulement que le signal a été lu.

## jods au fil du temps {#versions}

Les lignes de la page ci-dessous restent la mesure précédente, pas le tableau de page de la 7.0 ci-dessus. Les lignes du store ajoutent la 6.2.6 et la 7.0 de l'exécution du store du 2027-01-01. Une ligne sans nombre de cette exécution le dit.

| | 3.4 | 4.0 | 4.10 | 5.0 | 6.2.6 | 7.0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes (ms) | 57 | 41 | 43 | 33 | pas de données de cette exécution | pas de données de cette exécution |
| En ajouter 1 000 (ms) | 72 | 60 | 58 | 59 | pas de données de cette exécution | pas de données de cette exécution |
| Changer le texte d’une ligne (ms) | 7,3 | 5,7 | 5,3 | 3,9 | pas de données de cette exécution | pas de données de cette exécution |
| Sélectionner une ligne (ms) | 3,6 | 2,8 | 3,2 | 1,3 | pas de données de cette exécution | pas de données de cette exécution |
| Échanger les lignes 2 et 999 (ms) | 6,6 | 41 | 6,2 | 5,2 | pas de données de cette exécution | pas de données de cette exécution |
| Inverser l’ordre (ms) | 31 | 36 | 38 | 34 | pas de données de cette exécution | pas de données de cette exécution |
| Retirer une ligne (ms) | 23 | 6,1 | 6,8 | 4,9 | pas de données de cette exécution | pas de données de cette exécution |
| Mémoire JavaScript avec 1 000 lignes | 2,2 Mo | 2,3 Mo | 2,3 Mo | 0,8 Mo | pas de données de cette exécution | pas de données de cette exécution |
| Créer un store (par seconde) | 220 000 | 170 000 | 270 000 | 230 000 | 146 000 | 152 000 |
| Créer un store et lire tout son contenu (par seconde) | 10 000 | 5 900 | 7 800 | 8 700 | 5 636 | 5 468 |
| Changer une valeur (par seconde) | 1,2 M | 1,9 M | 2,0 M | 2,7 M | 3,06 M | 2,49 M |
| Changer une valeur à quatre niveaux (par seconde) | 530 000 | 1,1 M | 1,1 M | 1,1 M | 1,38 M | 1,23 M |
| Changer une valeur 1 000 fois dans un batch (par seconde) | 4 300 | 6 200 | 6 800 | 5 200 | 5 600 | 7 400 |
| Changer une valeur et copier le store (par seconde) | 1,2 M | 860 000 | 930 000 | 740 000 | 407 000 | 586 000 |
| Changer une valeur et lire une valeur calculée (par seconde) | 2,1 M | 1,4 M | 1,8 M | 1,9 M | 1,45 M | 2,23 M |
| Changer une valeur avec 100 abonnés (par seconde) | 22 000 | 21 000 | 27 000 | 50 000 | 81 000 | 237 000 |

Les nombres du store de la 6.2.6 et de la 7.0 viennent d'une exécution du 2027-01-01. Ce n'est pas la même mesure que les colonnes de la 3.4 à la 5.0.

**La version 5 a un nouveau cœur.** Par rapport à la 4.10, elle sélectionne une ligne en moins de la moitié du temps, prend environ un tiers de la mémoire JavaScript, et est presque deux fois plus rapide avec 100 abonnés. Dessiner 1 000 lignes, en changer une et en retirer une a pris environ un quart de temps en moins, et les changements simples sont 1,4 fois plus rapides.

**Plus lent qu'en 4.10 :** changer une valeur et copier le store, de 21 %, et 1 000 changements dans un batch, de 24 %. Mesuré seul, chacun dans son propre processus, c'était plus : copier allait environ deux fois moins vite, et le batch était plus lent d'environ un tiers. Créer un store a pris 13 % de temps en plus, ce qui peut être un hasard. Copier était le plus rapide en 3.4.

Prenez ces écarts comme une tendance, les bons comme les mauvais. Les tours d'une même version diffèrent tellement que certains ressemblent à ceux de l'autre version. Seulement pour sélectionner une ligne, chaque tour de la version 5 a été plus rapide que chacun de la 4.10.

Échanger des lignes était lent en 4.0, et la 4.3.1 l'a corrigé.

En 3.4, échanger des lignes et inverser l'ordre changeait seulement le texte dans les lignes. Depuis la 4.0, ce sont les lignes elles-mêmes qui se déplacent. Ces deux lignes du tableau ne comparent donc pas le même travail.

## Taille {#size}

Ce que vous importez pour créer un store de la façon habituelle (2027-01-02), minifié et compressé avec [size-limit](https://github.com/ai/size-limit). Pour Redux Toolkit, c'est `configureStore` avec `createSlice`. `node scripts/sizes/write.mjs` mesure à nouveau et met ce tableau à jour.

| Bibliothèque | Version | Import | Gzip |
| --- | --- | --- | ---: |
| jods | 6.3.0 | `{ store }` | 2,52 ko |
| valtio | 2.3.2 | `{ proxy }` | 964 o |
| zustand | 5.1.0 | `{ createStore }` | 209 o |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 ko |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 ko |

**À retenir :** jods est plus gros que Zustand, Valtio et Preact Signals, et plus petit que Redux Toolkit dans son usage habituel. `configureStore` seul fait 2,44 ko, moins que jods. L'essentiel de `store` est le code qui suit les objets et tableaux imbriqués, et ne prévient que les lecteurs de ce qui a changé. Valtio suit aussi les objets imbriqués, avec beaucoup moins de code.

[Taille du bundle](./bundle-size) montre ce que chaque fonction de jods ajoute.

## Comment nous avons mesuré {#method}

| | |
| --- | --- |
| Date | 2027-01-01 pour les vitesses de page de la 7.0 et les vitesses du store de la 7.0. 2027-01-02 pour les tailles de code de la 7.0. 2026-12-25 pour les vitesses précédentes du store |
| Versions | jods `e579cf771` pour les vitesses de page de la 7.0. jods 6.2.6, et `claude/seven` à `ac1f113da` plus `2a8b56923`, `27d2e7e01` et `e8d079af3`, pour les vitesses du store de la 7.0. jods `5.0.1`, `4.10.0`, `4.0.1` et `3.4.0` pour les vitesses précédentes du store. La compilation 7.0 de cette branche pour les tailles de code. Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.1`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | L'exécution de page de la 7.0 : Linux x64 avec 8 vCPU. L'exécution du store de la 7.0 : Linux x64. L'exécution précédente du store : un serveur cloud avec 4 cœurs à 2,3 GHz |
| Logiciels | L'exécution de page de la 7.0 : Node 24.24.0, Chrome 157.0.8103.78. L'exécution du store de la 7.0 : Node 24.24.0. L'exécution précédente du store : Node 22.24.0, Chrome 159 |

- Les nombres de page de la 7.0 sont la valeur centrale de 2 fois 7 tours, pas 15. Les nombres du store de la 7.0 sont la médiane de 7 tours intercalés, de `bench/store.mjs` adapté à la 7.0. Les nombres précédents du store restent la valeur centrale de 15 tours, chacun dans un autre ordre. Après chaque changement sur la page, un contrôle vérifie que le résultat est correct.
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
