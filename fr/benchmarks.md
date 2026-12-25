# Benchmarks

> Quelle est la vitesse de jods à côté de Preact, Lit, Valtio et Zustand ?

- **Sur la page,** jods dessine 1 000 lignes en 42 ms, et Preact et Lit en 38 ms. Nous comptons cela comme égal. Les petits changements prennent jusqu'à 3 ms de plus qu'avec la version la plus rapide de Preact, et changer une ligne sur dix prend 7 ms de plus.
- **Dans le store,** jods est 2,5 à 4 fois plus rapide que Valtio pour copier et pour les valeurs calculées. Valtio est jusqu'à 1,5 fois plus rapide pour les changements simples. Avec 100 abonnés sur un store, jods est le plus lent des quatre, et Valtio est environ 10 fois plus rapide.
- **Zustand et Preact signals** sont encore plus rapides pour les changements simples. Ils en font moins : ils ne suivent pas ce que vous changez dans un objet.
- **En taille,** jods est le plus gros de tous. Le tableau ci-dessous demande 9,5 ko de code avec jods, et 6 à 9 ko avec Preact ou Lit.

Vous ne verrez pas la plupart de ces différences. Un écran affiche une nouvelle image toutes les 16,7 ms. Changer, sélectionner, échanger ou retirer une ligne prend moins de la moitié avec chaque bibliothèque.

## Sur la page {#page}

Le même tableau de 1 000 lignes, dans Chrome. Millisecondes entre le changement et le moment où le navigateur a tout placé. **Moins, c'est mieux.**

|  | jods | Preact | Preact, lignes avec `memo` | Preact avec signals | Lit | jods, un élément par ligne | À la main |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes | 42 | 38 | 37 | 37 | 38 | 48 | 38 |
| En ajouter 1 000 | 60 | 54 | 59 | 50 | 63 | 77 | 55 |
| Changer le texte d’une ligne | 5,7 | 4,7 | 3,3 | 2,8 | 3,1 | 3,4 | 2,6 |
| Changer une ligne sur dix | 23 | 17 | 16 | 18 | 19 | 16 | 14 |
| Sélectionner une ligne | 3,1 | 2,6 | 0,9 | 0,9 | 1,8 | 3,1 | 0,3 |
| Échanger les lignes 2 et 999 | 7,2 | 5,3 | 4,5 | 4,4 | 5,5 | 6,9 | 3,7 |
| Inverser l’ordre | 36 | 33 | 40 | 34 | 36 | 44 | 40 |
| Retirer une ligne | 6,8 | 4,6 | 4,1 | 3,9 | 5,5 | 6,0 | 3,1 |
| Code à charger, avec gzip | 9,5 ko | 5,8 ko | 7,3 ko | 8,6 ko | 7,1 ko | 9,6 ko | 0,6 ko |

« À la main » n'utilise aucune bibliothèque, seulement ce que le navigateur propose.

**Là où jods est plus lent :** quand une ligne change, jods exécute à nouveau le code de toutes les lignes et n'écrit que ce qui a changé. Preact tout simple fait de même. Avec `memo` ou les signals, Preact n'exécute que la ligne qui a changé, ou même moins. Lit parcourt aussi toutes les lignes, mais plus vite.

**Un élément par ligne** fait cela dans jods. Changer une ligne est plus rapide, mais dessiner et ajouter des lignes prend 15 à 30 % de plus.

## Dans le store {#store}

Seulement l'état, sans page, dans Node. Nombre de fois par seconde. **Plus, c'est mieux.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Créer un store | 260 000 | 2 900 | **380 000** | **410 000** |
| Créer un store et lire tout son contenu | 8 200 | 2 400 | **160 000** | **140 000** |
| Changer une valeur | 1,9 M | 2,7 M | **8,6 M** | **9,8 M** |
| Changer une valeur à quatre niveaux | 1,3 M | 1,4 M | **5,7 M** | **5,1 M** |
| Changer une valeur 1 000 fois dans un batch | 4 500 | 3 400 | 9 500 | **25 000** |
| Changer une valeur et copier le store | **770 000** | 200 000 | – | – |
| Changer une valeur et lire une valeur calculée | 1,5 M | 560 000 | – | **22 M** |
| Changer une valeur avec 100 abonnés | 29 000 | 280 000 | **960 000** | 180 000 |

- **Valtio** est le plus proche parent : dans les deux, vous changez les valeurs directement, même en profondeur.
- **Zustand et Preact signals** gardent ici des objets simples. Vous remplacez ce qui a changé et copiez chaque niveau au passage. Preact signals peut aussi avoir un signal par valeur, ce qui serait encore plus rapide.
- **Créer :** jods prépare les valeurs intérieures à leur première lecture, et Valtio les prépare toutes d'un coup. La deuxième ligne est donc la plus juste.
- **Copier**, c'est `json()` dans jods et `snapshot()` dans Valtio. Les deux autres n'en ont pas besoin : leur état est remplacé, jamais modifié, c'est donc déjà une copie.
- **Les valeurs calculées** de Valtio viennent de son paquet supplémentaire `valtio-reactive`. Zustand n'en a pas.
- **Les abonnés** sont prévenus tout de suite dans chaque bibliothèque. Pour Valtio, il a fallu le demander : normalement, il les prévient un instant plus tard, une fois pour tous les changements. Le test du batch utilise cette façon normale. Zustand n'a pas de batch et les prévient 1 000 fois.
- **Avec 100 abonnés,** Zustand, Valtio et Preact signals sont beaucoup plus rapides. jods en fait plus à chaque appel : il note à nouveau ce que lit chaque abonné, pour n'appeler ensuite que ceux qu'un changement concerne. Valtio et Zustand appellent seulement chaque fonction, et Preact signals note seulement que le signal a été lu. Un changement avec 100 abonnés prend environ 0,035 ms avec jods.

## jods au fil du temps {#versions}

| | 3.4 | 4.0 | 4.4 | 4.7 |
| --- | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes (ms) | 51 | 43 | 36 | 42 |
| En ajouter 1 000 (ms) | 75 | 60 | 54 | 60 |
| Changer le texte d’une ligne (ms) | 7,0 | 5,6 | 5,1 | 5,7 |
| Échanger les lignes 2 et 999 (ms) | 7,2 | 41 | 6,7 | 7,2 |
| Inverser l’ordre (ms) | 31 | 41 | 42 | 36 |
| Retirer une ligne (ms) | 24 | 6,6 | 6,4 | 6,8 |
| Créer un store et lire tout son contenu (par seconde) | 10 000 | 7 700 | 7 100 | 8 200 |
| Changer une valeur (par seconde) | 1,4 M | 2,1 M | 2,1 M | 1,9 M |
| Changer une valeur à quatre niveaux (par seconde) | 470 000 | 1,1 M | 970 000 | 1,3 M |
| Changer une valeur et copier le store (par seconde) | 1,1 M | 980 000 | 1,3 M | 770 000 |
| Changer une valeur et lire une valeur calculée (par seconde) | 2,0 M | 1,6 M | 1,6 M | 1,5 M |

Depuis la 3.4, jods retire une ligne en moins d'un tiers du temps et change les valeurs profondes plus de deux fois plus vite. Échanger des lignes était lent en 4.0, et la 4.3.1 l'a corrigé. Un changement simple est un peu plus d'un tiers plus rapide. Changer une valeur puis copier le store, ou lire une valeur calculée, est plus lent qu'avant.

En 3.4, échanger des lignes et inverser l'ordre changeait seulement le texte dans les lignes. Depuis la 4.0, ce sont les lignes elles-mêmes qui se déplacent. Ces deux lignes du tableau ne comparent donc pas le même travail.

**Changer une valeur et copier le store était plus lent en 4.7.0 qu'en 4.4,** et ce n'était pas un hasard. [La 4.7.1 l'a corrigé](https://github.com/clamstew/jods/issues/478). Dessiner 1 000 lignes a pris 42 ms avec la 4.7 et 36 ms avec la 4.4, mais les tours d'une même version diffèrent de plus que cela. Il en va de même pour les autres différences entre ces deux versions.

## Taille {#size}

Ce que vous importez pour créer un store de la façon habituelle (2026-12-25), minifié et compressé avec [size-limit](https://github.com/ai/size-limit). Pour Redux Toolkit, c'est `configureStore` avec `createSlice`. `node scripts/sizes/write.mjs` mesure à nouveau et met ce tableau à jour.

| Bibliothèque | Version | Import | Gzip |
| --- | --- | --- | ---: |
| jods | 4.7.1 | `{ store }` | 4,48 ko |
| valtio | 2.3.2 | `{ proxy }` | 964 o |
| zustand | 5.1.0 | `{ createStore }` | 209 o |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 ko |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 ko |

**À retenir :** jods est plus gros que Zustand, Valtio et Preact Signals, et plus petit que Redux Toolkit dans son usage habituel. `configureStore` seul fait 2,44 ko, moins que jods. L'essentiel de `store` est le code qui suit les objets et tableaux imbriqués, et ne prévient que les lecteurs de ce qui a changé. Valtio suit aussi les objets imbriqués, avec beaucoup moins de code.

[Taille du bundle](https://jods.run/fr/bundle-size.md) montre ce que chaque fonction de jods ajoute.

## Comment nous avons mesuré {#method}

| | |
| --- | --- |
| Date | 2026-12-25 |
| Versions | jods `4.7.0`, `4.4.0`, `4.0.1` et `3.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | Un serveur cloud avec 4 cœurs à 2,3 GHz |
| Logiciels | Node 22.24.0, Chrome 159 |

- Chaque nombre est la valeur centrale de 21 tours, chacun dans un autre ordre. Après chaque changement sur la page, un contrôle vérifie que le résultat est correct.
- Tout vient de npm, dans la version que les gens installent. Seul Valtio reste en 2.x : npm donne déjà une alpha de la version 3, et `valtio-reactive` ne fonctionne pas avec elle.
- Les nombres varient d'un tour à l'autre, et ce jour-là ils ont beaucoup varié : la valeur la plus haute est souvent près du double de la plus basse. Considérez comme égales les différences de moins d'un tiers. Les valeurs les plus basses et les plus hautes sont dans [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- La ligne avec 100 abonnés était fausse jusqu'au 25 décembre 2026. Notre test ajoutait 100 fois la même fonction, et jods et Zustand ne gardent une fonction qu'une seule fois, ils avaient donc beaucoup moins à faire. Maintenant, chaque bibliothèque reçoit 100 fonctions différentes, et le test vérifie qu'elles sont toutes appelées. Nous avons mesuré cette ligne à nouveau, seule, pendant que d'autres programmes tournaient sur la machine.
- Nous avons écrit ces tests nous-mêmes. Si l'un d'eux est injuste envers une bibliothèque, [dites-le-nous](https://github.com/clamstew/jods/issues).

Lancez-les vous-même, en 30 minutes environ. Il vous faut Google Chrome, ou mettez dans `CHROME` le chemin d'un Chromium :

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 21
```

Pour savoir à quoi sert le mieux chaque bibliothèque, voir la [Comparaison](https://jods.run/fr/comparison.md).
