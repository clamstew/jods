# Comparaison

> jods face aux autres bibliothèques d'état, et quand en choisir une autre

# 🧠 Comparaison

jods est un store pour le navigateur : vous modifiez un objet ordinaire, et tout ce qui le lit se met à jour. Il a aussi des composants, l'annulation, la sauvegarde et la synchronisation, chacun dans son propre import.

## Lequel vous convient ? {#which}

| Vous voulez | Un bon choix |
| --- | --- |
| Modifier des objets ordinaires, avec ou sans framework | jods, Valtio ou MobX |
| Des Web Components avec état, annulation et sauvegarde dans une seule bibliothèque | jods |
| Un très petit store pour React | Zustand ou Jotai |
| Les valeurs isolées les plus rapides | Preact Signals |
| Un seul chemin strict pour chaque changement, et un grand écosystème | Redux Toolkit |
| Des étapes et des règles, comme une commande avec beaucoup d'états | XState |
| Plusieurs personnes qui écrivent dans le même texte ou la même liste | [Yjs](https://yjs.dev) ou [Automerge](https://automerge.org) |
| Des pages générées sur un serveur | Votre framework, par exemple React Router. jods peut garder l'état dans le navigateur |

jods est jeune, et ce n'est pas le plus petit. Comparez [les tailles](https://jods.run/fr/benchmarks.md#size) et [la vitesse](https://jods.run/fr/benchmarks.md).

## Les plus proches {#closest}

### Valtio

Avec [Valtio](https://github.com/pmndrs/valtio), vous modifiez aussi un objet ordinaire, y compris ses valeurs imbriquées. Dans React, `useSnapshot()` ne rend un composant que si quelque chose qu'il a lu a changé. `useJods()` rend à chaque changement du store : gardez donc de petits stores dans ce cas.

Valtio est plus petit. jods ajoute les composants, l'annulation, la sauvegarde et la synchronisation, et [dans nos tests](https://jods.run/fr/benchmarks.md#store) il est plus rapide pour copier l'état et pour les valeurs calculées, et plus lent pour les changements en profondeur et avec beaucoup d'abonnés.

### MobX

[MobX](https://github.com/mobxjs/mobx) suit ce que chaque lecteur utilise, comme jods. Il est utilisé depuis de nombreuses années, et il y a plus à apprendre, comme les actions et la façon de rendre une classe observable. Avec jods, il vous faut `store()`, et `computed()` pour les valeurs qui dépendent d'autres.

### Preact Signals

Chaque [Preact Signal](https://github.com/preactjs/signals) contient une valeur, que vous lisez et modifiez avec `.value`. C'est très rapide. Avec jods, vous écrivez `cart.items[0].quantity++` sur un objet ordinaire, et il trouve les lecteurs.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) est minuscule et marche aussi sans React. Vous remplacez l'état avec `set()`, en copiant ce qui a changé, et vous choisissez les valeurs avec des sélecteurs. Il a un middleware pour la sauvegarde, et pour le voyage dans le temps avec les Redux DevTools. Avec jods, vous modifiez l'objet lui-même, et il y a un import pour les boutons d'annulation de votre app.

### Lit

[Lit](https://lit.dev) sert à créer des composants, comme `jods/element` avec `jods/html`, et les templates se ressemblent. Lit est plus petit, peut refléter les propriétés dans les attributs, et a un paquet expérimental pour le rendu sur un serveur. Dans Lit, vous déclarez chaque propriété qui déclenche un rendu, et vous apportez votre propre store pour l'état partagé. Dans jods, les composants suivent tout store qu'ils lisent. Vous pouvez aussi [utiliser un store jods dans Lit](https://jods.run/fr/guides/web-components-reference.md#lit).

## Autres

| Bibliothèque | Comment elle fonctionne | Face à jods |
| --- | --- | --- |
| [Redux Toolkit](https://github.com/reduxjs/redux-toolkit) | Des actions et des reducers, avec Immer. C'est aujourd'hui la façon habituelle d'utiliser [Redux](https://redux.js.org) | Plus d'étapes par changement, et un journal clair de tous. jods n'a pas d'actions |
| [Jotai](https://github.com/pmndrs/jotai) | De petits atomes à combiner, surtout pour React | jods garde les valeurs liées dans un seul objet |
| [Recoil](https://github.com/facebookexperimental/Recoil) | Des atomes et des sélecteurs pour React | Son dépôt est archivé. Ne commencez pas une nouvelle app avec lui |
| [`useState` de React](https://react.dev) | L'état dans un composant | Suffit pour un composant. Prenez un store quand plusieurs partagent l'état |
| [Svelte](https://svelte.dev) | Des valeurs réactives intégrées au framework | Dans une app Svelte, commencez par ce que Svelte propose |
| [Hookstate](https://github.com/avkonst/hookstate) | `useState`, étendu à l'état partagé et imbriqué | Pour React seulement |
| [Effector](https://github.com/effector/effector) | Des événements, des stores et des effets à relier | Plus d'idées à apprendre, et adapté aux flux complexes |
| [XState](https://github.com/statelyai/xstate) | Des machines à états et des acteurs | Résout un autre problème. Vous pouvez utiliser les deux |
| [Relay](https://github.com/facebook/relay) | Les données d'un serveur GraphQL | Pour les données du serveur. jods est pour l'état de la page |
| [RxJS](https://github.com/ReactiveX/rxjs) | Des flux d'événements, avec beaucoup d'opérateurs | Ce n'est pas un store. [`jods/stream`](https://jods.run/fr/streaming.md) place seulement des événements dans un store |

## Sans bibliothèque

Pour un seul petit widget, le navigateur seul est plus léger et plus rapide. Nous avons [écrit les mêmes composants des deux façons](https://jods.run/fr/guides/web-components.md#by-hand), avec les chiffres.

Quelque chose est faux ou injuste ici ? [Dites-le-nous](https://github.com/clamstew/jods/issues).
