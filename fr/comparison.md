# Comparaison

> jods face aux autres bibliothèques d'état, et quand en choisir une autre

# 🧠 Comparaison

jods est une abstraction de Web Components avec un vrai store : vous modifiez un objet ordinaire, et tout ce qui le lit se met à jour. Il a aussi l'annulation, la sauvegarde et la synchronisation, chacun dans son propre import.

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

Avec [Valtio](https://github.com/pmndrs/valtio), vous modifiez aussi un objet ordinaire, y compris ses valeurs imbriquées. Dans React, `useSnapshot()` et `useJods()` ne rendent un composant que si quelque chose qu'il a lu a changé. Dans Preact, `useJods()` suit la même règle de lecture imbriquée.

Valtio est plus petit. jods ajoute les composants, l'annulation, la sauvegarde et la synchronisation, et [dans nos tests](https://jods.run/fr/benchmarks.md#store) il est plus rapide pour copier l'état et pour les valeurs calculées, et plus lent pour les changements en profondeur et avec beaucoup d'abonnés.

### MobX

[MobX](https://github.com/mobxjs/mobx) suit ce que chaque lecteur utilise, comme jods. Il est utilisé depuis de nombreuses années, et il y a plus à apprendre, comme les actions et la façon de rendre une classe observable. Avec jods, il vous faut `store()`, et `computed()` pour les valeurs qui dépendent d'autres.

### Preact Signals

Chaque [Preact Signal](https://github.com/preactjs/signals) contient une valeur, que vous lisez et modifiez avec `.value`. C'est très rapide. Avec jods, vous écrivez `cart.items[0].quantity++` sur un objet ordinaire, et il trouve les lecteurs.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) est minuscule et marche aussi sans React. Vous remplacez l'état avec `set()`, en copiant ce qui a changé, et vous choisissez les valeurs avec des sélecteurs. Il a un middleware pour la sauvegarde, et pour le voyage dans le temps avec les Redux DevTools. Avec jods, vous modifiez l'objet lui-même, et il y a un import pour les boutons d'annulation de votre app.

### Lit

[Lit](https://lit.dev) se situe dans la même couche de Web Components que jods. Voir la comparaison complète ci-dessous, y compris FAST Element, Hybrids, Atomico, Stencil et Lume Element. Vous pouvez aussi [utiliser un store jods dans Lit](https://jods.run/fr/guides/web-components-reference.md#lit).

## Bibliothèques de Web Components {#web-components}

jods concurrence directement les bibliothèques qui rendent réactifs les custom elements natifs : Lit, FAST Element, Hybrids, Atomico, Stencil, Lume Element, et d'autres comme Web Component Base. Ces bibliothèques rendent chaque composant réactif via ses propres propriétés ou décorateurs. Avec jods, les composants réagissent à un store partagé, objet ordinaire et sérialisable en JSON, donc l'état de l'app n'a pas à passer par les propriétés de l'élément. Le même store marche aussi depuis React et Preact.

Vue, Svelte, Solid et Angular peuvent produire des custom elements, mais ce sont des frameworks complets qui compilent vers eux. Ils ne sont pas construits sur la plateforme Custom Elements comme le sont ces bibliothèques.

Soyons justes : Lit et FAST mènent sur la taille de l'écosystème, la maturité, l'outillage SSR et les catalogues de composants. Préférez-les quand vous avez besoin de cette profondeur aujourd'hui. Préférez jods quand vous voulez un store partagé comme source de réactivité, sans build pour le chemin par défaut, et le même état depuis React ou Preact.

Les tailles ci-dessous sont minifiées et gzip, mesurées avec size-limit 11 et `@size-limit/preset-small-lib` de la même façon que jods se mesure lui-même. Relancez avec `node scripts/sizes/measure-wc.mjs`. Les tailles de jods viennent de `bench/sizes.json`.

| Bibliothèque | Modèle de programmation | Réactivité | VDOM | Étape de build | État partagé | Taille |
| --- | --- | --- | --- | --- | --- | --- |
| jods (`store` + `jods/element` + `jods/html`) | classe + `render()` | lectures d'un `store()` partagé | non | non | store de premier plan | 7,65 ko (bench/sizes.json, jods 6.2.6) |
| jods (`store` + `jods/element` + `jods/h`) | classe + `build()` + `render()` | lectures d'un `store()` partagé | non | non | store de premier plan | 4,68 ko |
| jods (`store` + `jods/element`) | classe + `build()` + `render()` | lectures d'un `store()` partagé | non | non | store de premier plan | 4,42 ko |
| [Lit](https://lit.dev) 3.3.3 | classe + `render()` | `@state` / `static properties` | non | non pour JS | apportez le vôtre, ou `@lit/context` | 5,75 ko, `LitElement` + `html` |
| [FAST Element](https://www.fast.design) 3.1.4 | classe + template | `@observable` | non | non pour JS | observables ; état réactif optionnel | 14,98 ko |
| [Hybrids](https://hybrids.js.org) 9.2.3 | objet ordinaire + `define` | descripteurs de propriété | non | non | `store` intégré | 10,10 ko |
| [Atomico](https://atomico.gitbook.io) 2.2.0 | fonction + hooks | `useProp` | oui | oui pour JSX | props / hooks | 4,21 ko |
| [Stencil](https://stenciljs.com) 4.45.8 | classe + JSX, compilateur | `@State` | oui | oui | `@stencil/store` en option | 4,20 ko, compteur compilé |
| [Lume Element](https://github.com/lume/element) 0.17.1 | classe + template | `@attribute` / signals | non | oui pour les décorateurs | signals ; écosystème Solid | 17,88 ko avec `solid-js/html` |

Chaque taille jods inclut un `store()` complet pour la gestion d'état. Les tailles des autres bibliothèques incluent seulement la base du composant et le templating ou la réactivité, sans bibliothèque d'état partagé. Hybrids a son propre [`store`](https://hybrids.js.org/#/store/usage.md). Sa taille ici couvre seulement `html` et `define`, donc ce store est exclu. Avec `store` inclus, la même méthode mesure 16,36 ko.

Stencil est un compilateur. La taille est un compteur minimal construit avec `dist-custom-elements` et `externalRuntime: false`, puis mesuré avec la même méthode size-limit. Il exclut `@stencil/store`. Lit sans décorateurs est montré parce que cela correspond à l'exemple JS ci-dessous. Avec `@customElement` et `@state` la même méthode mesure 6,14 ko. Lume seul, sans `solid-js/html`, mesure 10,85 ko ; le compteur documenté importe les deux.

### Le même compteur

jods garde le store dans un fichier et chaque classe d'élément dans son propre fichier. Préférez d'abord `jods/html`, puis `jods/h`, puis `jods/element` seul.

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

#### Lit

API du [guide des propriétés réactives de Lit](https://lit.dev/docs/components/properties/). L'état vit sur l'élément.

```js
import { LitElement, html } from "lit";

class MyCounter extends LitElement {
  static properties = {
    count: { state: true },
  };

  constructor() {
    super();
    this.count = 0;
  }

  render() {
    return html`
      <button @click=${() => this.count++}>+</button>
      <b>${this.count}</b>
    `;
  }
}
customElements.define("my-counter", MyCounter);
```

#### FAST Element

API de [FAST Element 3](https://www.npmjs.com/package/@microsoft/fast-element) : `FASTElement.define`, `observable`. L'état vit sur l'élément.

```js
import { FASTElement, html, observable } from "@microsoft/fast-element";

class MyCounter extends FASTElement {
  constructor() {
    super();
    this.count = 0;
  }

  increment() {
    this.count++;
  }
}
observable(MyCounter.prototype, "count");

MyCounter.define({
  name: "my-counter",
  template: html`
    <button @click="${(x) => x.increment()}">+</button>
    <b>${(x) => x.count}</b>
  `,
});
```

#### Hybrids

API du [coup d'œil Hybrids](https://hybrids.js.org/). L'état est une propriété de l'objet de définition.

```js
import { html, define } from "hybrids";

function increase(host) {
  host.count += 1;
}

define({
  tag: "my-counter",
  count: 0,
  render: ({ count }) => html`
    <button onclick="${increase}">+</button>
    <b>${count}</b>
  `,
});
```

#### Atomico

API du [guide de migration React vers Atomico](https://atomico.gitbook.io/doc/guides/atomico-and-react/from-react-to-atomico). Atomico rend via un DOM virtuel ([types](https://github.com/atomicojs/atomico/blob/2.2.0/types/core.d.ts#L53), [`render.js`](https://github.com/atomicojs/atomico/blob/2.2.0/src/render.js#L226)). JSX a besoin d'une étape de build. Un appel manuel à `h()` marche encore sans. [Atomico 2](https://github.com/atomicojs/atomico/releases/tag/2.0.0) a retiré le tag de template `html`. L'état est une prop du composant via `useProp`.

```jsx
import { c, useProp } from "atomico";

function counter() {
  const [count, setCount] = useProp("count");
  return (
    <host>
      <button onClick={() => setCount((n) => n + 1)}>+</button>
      <b>{count}</b>
    </host>
  );
}

counter.props = { count: { type: Number, value: 0 } };

customElements.define("my-counter", c(counter));
```

#### Stencil

API de la [doc `@State` de Stencil](https://stenciljs.com/docs/state). Stencil fournit un DOM virtuel à l'exécution ([`vdom-render.ts`](https://github.com/stenciljs/core/blob/v4.45.8/src/runtime/vdom/vdom-render.ts#L1074)). Il compile ceci en custom element. L'état vit sur l'instance.

```tsx
import { Component, State, h } from "@stencil/core";

@Component({ tag: "my-counter", shadow: true })
export class MyCounter {
  @State() count = 0;

  render() {
    return <button onClick={() => this.count++}>{this.count}</button>;
  }
}
```

#### Lume Element

API du [README de Lume Element](https://github.com/lume/element). Aujourd'hui les décorateurs ont besoin d'une étape de compilation. La réactivité vient des décorateurs d'attributs et des templates Solid.

```js
import { Element, element, numberAttribute } from "@lume/element";
import html from "solid-js/html";

@element("my-counter")
class MyCounter extends Element {
  @numberAttribute count = 0;

  template = () => html`
    <button onclick=${() => this.count++}>
      ${() => this.count}
    </button>
  `;
}
```

Pour savoir pourquoi jods choisit un store partagé plutôt que des propriétés par élément, voir [Pourquoi jods pour les Web Components](https://jods.run/fr/guides/why-jods-web-components.md).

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
