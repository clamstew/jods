# Benchmarks

> Quelle est la vitesse de jods à côté de Preact, Lit, Valtio et Zustand ?

- **Sur la page,** jods dessine et ajoute 1 000 lignes aussi vite que Preact et Lit. Les petits changements prennent jusqu'à 3 ms de plus qu'avec la version la plus rapide de Preact.
- **Dans le store,** jods est 3 à 5 fois plus rapide que Valtio pour copier, pour les valeurs calculées et avec beaucoup d'abonnés. Valtio est jusqu'à deux fois plus rapide pour les changements simples.
- **Zustand et Preact signals** sont encore plus rapides pour les changements simples. Ils en font moins : ils ne suivent pas ce que vous changez dans un objet.
- **En taille,** jods est le plus gros de tous. Le tableau ci-dessous demande 10 ko de code avec jods, et 6 à 9 ko avec Preact ou Lit.

Vous ne verrez pas la plupart de ces différences. Un écran affiche une nouvelle image toutes les 16,7 ms. Changer, sélectionner, échanger ou retirer une ligne prend moins de la moitié avec chaque bibliothèque.

## Sur la page {#page}

Le même tableau de 1 000 lignes, dans Chrome. Millisecondes entre le changement et le moment où le navigateur a tout placé. **Moins, c'est mieux.**

|  | jods | Preact | Preact, lignes avec `memo` | Preact avec signals | Lit | jods, un élément par ligne | À la main |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dessiner 1 000 lignes | 34 | 32 | 35 | 38 | 34 | 45 | 34 |
| En ajouter 1 000 | 48 | 48 | 50 | 52 | 50 | 63 | 50 |
| Changer le texte d’une ligne | 4,2 | 4,1 | 3,0 | 2,2 | 2,4 | 2,5 | 2,1 |
| Changer une ligne sur dix | 15 | 17 | 14 | 14 | 14 | 14 | 16 |
| Sélectionner une ligne | 2,5 | 2,1 | 0,7 | 0,8 | 1,5 | 2,2 | 0,2 |
| Échanger les lignes 2 et 999 | 6,1 | 4,6 | 3,5 | 3,9 | 4,6 | 4,9 | 2,7 |
| Inverser l’ordre | 35 | 35 | 34 | 37 | 39 | 39 | 39 |
| Retirer une ligne | 5,5 | 4,7 | 2,9 | 3,4 | 4,7 | 5,5 | 2,8 |
| Code à charger, avec gzip | 10 ko | 5,8 ko | 7,3 ko | 8,6 ko | 7,1 ko | 10 ko | 0,6 ko |

« À la main » n'utilise aucune bibliothèque, seulement ce que le navigateur propose.

**Là où jods est plus lent :** quand une ligne change, jods exécute à nouveau le code de toutes les lignes et n'écrit que ce qui a changé. Preact tout simple fait de même. Avec `memo` ou les signals, Preact n'exécute que la ligne qui a changé, ou même moins. Lit parcourt aussi toutes les lignes, mais plus vite.

**Un élément par ligne** fait cela dans jods. Changer une ligne est plus rapide, mais dessiner toutes les lignes est plus lent.

## Dans le store {#store}

Seulement l'état, sans page, dans Node. Nombre de fois par seconde. **Plus, c'est mieux.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Créer un store | 300 000 | 3 500 | **440 000** | **470 000** |
| Créer un store et lire tout son contenu | 9 800 | 3 100 | **200 000** | **210 000** |
| Changer une valeur | 2,2 M | 4,3 M | 9,9 M | **15 M** |
| Changer une valeur à quatre niveaux | 1,4 M | 2,2 M | **7,9 M** | **8,0 M** |
| Changer une valeur 1 000 fois dans un batch | 6 900 | 4 400 | 9 400 | **33 000** |
| Changer une valeur et copier le store | **1,6 M** | 300 000 | – | – |
| Changer une valeur et lire une valeur calculée | 2,4 M | 720 000 | – | **30 M** |
| Changer une valeur avec 100 abonnés | 1,7 M | 360 000 | **9,8 M** | 380 000 |

- **Valtio** est le plus proche parent : dans les deux, vous changez les valeurs directement, même en profondeur.
- **Zustand et Preact signals** gardent ici des objets simples. Vous remplacez ce qui a changé et copiez chaque niveau au passage. Preact signals peut aussi avoir un signal par valeur, ce qui serait encore plus rapide.
- **Créer :** jods prépare les valeurs intérieures à leur première lecture, et Valtio les prépare toutes d'un coup. La deuxième ligne est donc la plus juste.
- **Copier**, c'est `json()` dans jods et `snapshot()` dans Valtio. Les deux autres n'en ont pas besoin : leur état est remplacé, jamais modifié, c'est donc déjà une copie.
- **Les valeurs calculées** de Valtio viennent de son paquet supplémentaire `valtio-reactive`. Zustand n'en a pas.
- **Les abonnés** sont prévenus tout de suite dans chaque bibliothèque. Pour Valtio, il a fallu le demander : normalement, il les prévient un instant plus tard, une fois pour tous les changements. Le test du batch utilise cette façon normale. Zustand n'a pas de batch et les prévient 1 000 fois.

## jods au fil du temps {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Dessiner 1 000 lignes (ms) | 54 | 38 | 34 |
| En ajouter 1 000 (ms) | 73 | 59 | 48 |
| Changer le texte d’une ligne (ms) | 5,5 | 4,7 | 4,2 |
| Échanger les lignes 2 et 999 (ms) | 6,3 | 36 | 6,1 |
| Inverser l’ordre (ms) | 25 | 34 | 35 |
| Retirer une ligne (ms) | 21 | 5,9 | 5,5 |
| Créer un store et lire tout son contenu (par seconde) | 16 000 | 9 500 | 9 800 |
| Changer une valeur (par seconde) | 1,9 M | 2,6 M | 2,2 M |
| Changer une valeur à quatre niveaux (par seconde) | 790 000 | 1,4 M | 1,4 M |
| Changer une valeur et copier le store (par seconde) | 1,7 M | 1,6 M | 1,6 M |
| Changer une valeur et lire une valeur calculée (par seconde) | 2,8 M | 2,4 M | 2,4 M |

Depuis la 3.4, jods dessine 1 000 lignes plus vite, retire une ligne en un quart du temps et change les valeurs profondes presque deux fois plus vite. Échanger des lignes était lent en 4.0, et la 4.3.1 l'a corrigé. Inverser tout l'ordre est plus lent qu'avant, tout comme lire en entier un nouveau store pour la première fois. Les autres différences sont trop petites pour compter.

## Taille {#size}

Ce que vous importez pour créer un store de la façon habituelle (2026-12-24), minifié et compressé avec [size-limit](https://github.com/ai/size-limit). Pour Redux Toolkit, c'est `configureStore` avec `createSlice`. `node scripts/sizes/write.mjs` mesure à nouveau et met ce tableau à jour.

| Bibliothèque | Version | Import | Gzip |
| --- | --- | --- | ---: |
| jods | 4.7.0 | `{ store }` | 4,48 ko |
| valtio | 2.3.2 | `{ proxy }` | 964 o |
| zustand | 5.1.0 | `{ createStore }` | 209 o |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 ko |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 ko |

**À retenir :** jods est plus gros que Zustand, Valtio et Preact Signals, et plus petit que Redux Toolkit dans son usage habituel. `configureStore` seul fait 2,44 ko, moins que jods. L'essentiel de `store` est le code qui suit les objets et tableaux imbriqués, et ne prévient que les lecteurs de ce qui a changé. Valtio suit aussi les objets imbriqués, avec beaucoup moins de code.

[Taille du bundle](https://jods.run/fr/bundle-size.md) montre ce que chaque fonction de jods ajoute.

## Comment nous avons mesuré {#method}

| | |
| --- | --- |
| Date | 2026-12-24 |
| Versions | jods `4.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | Un serveur cloud avec 4 cœurs à 2,3 GHz |
| Logiciels | Node 22.24.0, Chrome 159 |

- Chaque nombre est la valeur centrale de 7 tours, chacun dans un autre ordre. Après chaque changement sur la page, un contrôle vérifie que le résultat est correct.
- Tout vient de npm, dans la version que les gens installent.
- Les nombres varient d'un tour à l'autre. Considérez comme égales les différences de moins d'un tiers. Les valeurs les plus basses et les plus hautes sont dans [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- Nous avons écrit ces tests nous-mêmes. Si l'un d'eux est injuste envers une bibliothèque, [dites-le-nous](https://github.com/clamstew/jods/issues).

Lancez-les vous-même, en 10 minutes environ. Il vous faut Google Chrome, ou mettez dans `CHROME` le chemin d'un Chromium :

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

Pour savoir à quoi sert le mieux chaque bibliothèque, voir la [Comparaison](https://jods.run/fr/comparison.md).
