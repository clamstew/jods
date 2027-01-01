# Comparison

> How jods compares with other state libraries, and when to pick another one

# 🧠 Comparison

jods is a Web Components abstraction with a real store: you change a plain object, and whatever reads it updates. It also has undo, saving and sync, each as its own import.

## Which one fits? {#which}

| You want | A good choice |
| --- | --- |
| To change plain objects, with or without a framework | jods, Valtio or MobX |
| Web Components with state, undo and saving from one library | jods |
| A very small store for React | Zustand or Jotai |
| The fastest single values | Preact Signals |
| One strict path for every change, and a large ecosystem | Redux Toolkit |
| Steps and rules, such as a checkout with many states | XState |
| Many people typing in the same text or list | [Yjs](https://yjs.dev) or [Automerge](https://automerge.org) |
| Pages drawn on a server | Your framework, such as React Router. jods can hold the state in the browser |

jods is young, and it is not the smallest. See [the sizes](https://jods.run/benchmarks.md#size) and [the speed](https://jods.run/benchmarks.md) side by side.

## The closest ones {#closest}

### Valtio

[Valtio](https://github.com/pmndrs/valtio) also lets you change a plain object, nested values too. In React, `useSnapshot()` and `useJods()` both render a component only when something it read has changed. In Preact, `useJods()` follows the same nested-read rule.

Valtio is smaller. jods adds components, undo, saving and sync, and [in our tests](https://jods.run/benchmarks.md#store) it is faster at copying the state and at computed values, and slower at changes deep inside and with many subscribers.

### MobX

[MobX](https://github.com/mobxjs/mobx) follows what each reader uses, like jods. It has many years of use, and more to learn, such as actions and how to mark a class as observable. In jods you need `store()`, and `computed()` for values that follow.

### Preact Signals

[Preact Signals](https://github.com/preactjs/signals) hold one value each, which you read and write through `.value`. That is very fast. With jods, you write `cart.items[0].quantity++` on a normal object, and it finds the readers.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) is tiny and also works without React. You replace state with `set()`, copying what changed, and pick values with selectors. It has middleware for saving, and for time travel in the Redux DevTools. In jods you change the object itself, and there is an import for undo buttons in your app.

### Lit

[Lit](https://lit.dev) sits in the same Web Components layer as jods. See the full side-by-side below, including FAST Element, Hybrids, Atomico, Stencil and Lume Element. You can also [use a jods store in Lit](https://jods.run/guides/web-components-reference.md#lit).

## Web Components libraries {#web-components}

jods competes directly with libraries that make native custom elements reactive: Lit, FAST Element, Hybrids, Atomico, Stencil, Lume Element, and others such as Web Component Base. Those libraries make each component reactive through its own properties or decorators. With jods, components react to a shared, plain-object, JSON-serializable store, so app state does not have to be threaded through element properties. The same store also works from React and Preact.

Vue, Svelte, Solid and Angular can output custom elements, but they are full frameworks that compile to them. They are not built on the Custom Elements platform the way these libraries are.

Be fair: Lit and FAST lead on ecosystem size, maturity, SSR tooling and component catalogs. Prefer them when you need that depth today. Prefer jods when you want a shared store as the reactivity source, zero build for the default path, and the same state from React or Preact.

Sizes below are minified + gzip, measured with size-limit 11 and `@size-limit/preset-small-lib` the same way jods measures itself. Re-run with `node scripts/sizes/measure-wc.mjs`. jods sizes come from `bench/sizes.json`.

| Library | Programming model | Reactivity | VDOM | Build step | Shared state | Size |
| --- | --- | --- | --- | --- | --- | --- |
| jods (`store` + `jods/element` + `jods/html`) | class + `render()` | shared `store()` reads | no | no | first-class store | 7.44 kB (bench/sizes.json, jods 6.2.4) |
| jods (`store` + `jods/element` + `jods/h`) | class + `build()` + `render()` | shared `store()` reads | no | no | first-class store | 4.68 kB |
| jods (`store` + `jods/element`) | class + `build()` + `render()` | shared `store()` reads | no | no | first-class store | 4.42 kB |
| [Lit](https://lit.dev) 3.3.3 | class + `render()` | `@state` / `static properties` | no | no for JS | bring your own, or `@lit/context` | 5.75 kB (`LitElement` + `html`) |
| [FAST Element](https://www.fast.design) 3.1.4 | class + template | `@observable` | no | no for JS | observables; optional reactive state | 14.98 kB |
| [Hybrids](https://hybrids.js.org) 9.2.3 | plain object + `define` | property descriptors | no | no | built-in `store` | 10.10 kB |
| [Atomico](https://atomico.gitbook.io) 2.2.0 | function + hooks | `useProp` | yes | yes for JSX | props / hooks | 4.21 kB |
| [Stencil](https://stenciljs.com) 4.45.8 | class + JSX, compiler | `@State` | yes | yes | optional `@stencil/store` | 4.20 kB compiled counter |
| [Lume Element](https://github.com/lume/element) 0.17.1 | class + template | `@attribute` / signals | no | yes for decorators | signals; Solid ecosystem | 17.88 kB with `solid-js/html` |

Every jods size includes a full `store()` for state management. The other libraries' sizes include the component base and templating or reactivity only, with no shared state library. Hybrids has its own [`store`](https://hybrids.js.org/#/store/usage.md). Its size here covers `html` and `define` only, so that store is left out. With `store` included the same method measures 16.36 kB.

Stencil is a compiler. The size is a minimal counter built with `dist-custom-elements` and `externalRuntime: false`, then measured with the same size-limit method. It leaves out `@stencil/store`. Lit without decorators is shown because that matches the JS example below. With `@customElement` and `@state` the same method measures 6.14 kB. Lume alone, without `solid-js/html`, measures 10.85 kB; the documented counter imports both.

### The same counter

jods keeps the store in one file and each element class in its own file. Prefer `jods/html` first, then `jods/h`, then plain `jods/element`.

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

API from the [Lit reactive properties guide](https://lit.dev/docs/components/properties/). State lives on the element.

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

API from [FAST Element 3](https://www.npmjs.com/package/@microsoft/fast-element) (`FASTElement.define`, `observable`). State lives on the element.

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

API from the [Hybrids quick look](https://hybrids.js.org/). State is a property on the definition object.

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

API from the [Atomico React migration guide](https://atomico.gitbook.io/doc/guides/atomico-and-react/from-react-to-atomico). Atomico renders through a virtual DOM ([types](https://github.com/atomicojs/atomico/blob/2.2.0/types/core.d.ts#L53), [`render.js`](https://github.com/atomicojs/atomico/blob/2.2.0/src/render.js#L226)). JSX needs a build step. A manual `h()` call still works without one. [Atomico 2](https://github.com/atomicojs/atomico/releases/tag/2.0.0) removed the `html` template tag. State is a component prop via `useProp`.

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

API from the [Stencil `@State` docs](https://stenciljs.com/docs/state). Stencil ships a runtime virtual DOM ([`vdom-render.ts`](https://github.com/stenciljs/core/blob/v4.45.8/src/runtime/vdom/vdom-render.ts#L1074)). It compiles this to a custom element. State lives on the instance.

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

API from the [Lume Element README](https://github.com/lume/element). Decorators need a compile step today. Reactivity comes from attribute decorators and Solid templates.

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

For why jods chooses a shared store over per-element properties, see [Why jods for Web Components](https://jods.run/guides/why-jods-web-components.md).

## Others

| Library | How it works | Compared with jods |
| --- | --- | --- |
| [Redux Toolkit](https://github.com/reduxjs/redux-toolkit) | Actions and reducers, with Immer. This is the usual way to use [Redux](https://redux.js.org) today | More steps for each change, and a clear log of them. jods has no actions |
| [Jotai](https://github.com/pmndrs/jotai) | Small atoms that you combine, mainly for React | jods keeps related values in one object |
| [Recoil](https://github.com/facebookexperimental/Recoil) | Atoms and selectors for React | Its repository is archived. Do not start a new app with it |
| [React `useState`](https://react.dev) | State inside one component | Enough for one component. Use a store when several share the state |
| [Svelte](https://svelte.dev) | Reactive values built into the framework | In a Svelte app, start with what Svelte has |
| [Hookstate](https://github.com/avkonst/hookstate) | `useState`, extended to shared and nested state | For React only |
| [Effector](https://github.com/effector/effector) | Events, stores and effects that you connect | More ideas to learn, and good for complex flows |
| [XState](https://github.com/statelyai/xstate) | State machines and actors | Solves another problem. You can use both |
| [Relay](https://github.com/facebook/relay) | Data from a GraphQL server | For server data. jods is for the state in the page |
| [RxJS](https://github.com/ReactiveX/rxjs) | Streams of events, with many operators | Not a store. [`jods/stream`](https://jods.run/streaming.md) only puts events into one |

## Without a library

For one small widget, the browser alone is smaller and faster. We [wrote the same components both ways](https://jods.run/guides/web-components.md#by-hand), with the numbers.

Is something here wrong or unfair? [Tell us](https://github.com/clamstew/jods/issues).
