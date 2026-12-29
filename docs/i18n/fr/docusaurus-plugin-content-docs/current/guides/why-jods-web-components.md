---
title: Pourquoi jods pour les Web Components
description: Des custom elements natifs, sans VDOM, sans build, plus un store sérialisable partagé entre composants et frameworks
---

# Pourquoi jods pour les Web Components

jods est une abstraction de Web Components avec un vrai store. Utilisez-le quand vous voulez des custom elements natifs qui suivent l'état partagé de l'app, sans adopter un framework UI complet.

## Custom elements natifs

Un composant jods est une vraie sous-classe de `HTMLElement`. Vous l'enregistrez avec `MyElement.define("my-element")`, puis vous utilisez `<my-element>` en HTML simple, ou dans React, Vue ou Svelte. Il n'y a pas d'arbre de composants propriétaire. Le navigateur gère le cycle de vie de l'élément.

## Sans VDOM

`jods/html` met à jour le DOM sur place. Le focus, la sélection et le texte saisi restent en place pendant que les valeurs changent. Lit, FAST Element, Hybrids et Lume Element se passent aussi d'un DOM virtuel. Atomico et Stencil en utilisent un. Préférez d'abord `jods/html`. Si vous avez besoin d'un bundle plus petit, utilisez `jods/h`, puis `jods/element` seul avec `document.createElement`.

## Sans build pour le chemin par défaut

Importez depuis `jods`, `jods/element` et `jods/html` dans une page à modules ES natifs. Les décorateurs et JSX sont optionnels ailleurs dans l'écosystème. jods ne les exige pas.

## Un store sérialisable partagé entre composants et frameworks

D'autres bibliothèques de Web Components rendent chaque élément réactif via ses propres propriétés ou décorateurs. Avec jods, les composants réagissent à un `store()` partagé : un objet ordinaire dont `json()` peut prendre un instantané. Plusieurs éléments lisent le même store sans faire passer les valeurs par les attributs. Le même objet marche avec `useJods()` dans React ou Preact, donc vous pouvez déplacer un composant à la fois.

```js
// stores.js
import { store } from "jods";

export const counter = store({ count: 0 });
```

```js
// my-counter.js
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter } from "./stores";

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>+</button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
```

## Quand une autre bibliothèque convient mieux

Lit et FAST Element sont plus forts sur la taille de l'écosystème, la maturité, l'outillage SSR et les catalogues de composants prêts à l'emploi. Choisissez-les quand cette profondeur compte plus qu'un store partagé de premier plan. Choisissez Stencil quand vous voulez un flux centré sur le compilateur et JSX. Choisissez Hybrids ou Atomico quand leurs modèles de programmation conviennent à votre équipe. jods est jeune. Comparez les tailles et les API dans [Comparaison](../comparison#web-components), puis choisissez le compromis que vous voulez.
