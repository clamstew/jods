---
title: Why jods for Web Components
description: Native custom elements, no VDOM, zero build, plus a serializable store shared across components and frameworks
---

# Why jods for Web Components

jods is a Web Components abstraction with a real store. Use it when you want native custom elements that follow shared app state, without adopting a full UI framework.

## Native custom elements

A jods component is a real `HTMLElement` subclass. You register it with `MyElement.define("my-element")`, then use `<my-element>` in plain HTML, or inside React, Vue or Svelte. There is no proprietary component tree. The browser owns the element lifecycle.

## No VDOM

`jods/html` updates the DOM in place. Focus, selection and typed text stay put while values change. Lit, FAST Element, Hybrids and Lume Element also skip a virtual DOM. Atomico and Stencil use one. Prefer `jods/html` first. If you need a smaller bundle, use `jods/h`, then plain `jods/element` with `document.createElement`.

## Zero build for the default path

Import from `jods`, `jods/element` and `jods/html` in a native ES module page. Decorators and JSX are optional elsewhere in the ecosystem. jods does not require them.

## A serializable store shared across components and frameworks

Other Web Component libraries make each element reactive through its own properties or decorators. With jods, components react to a shared `store()`: a plain object that `json()` can snapshot. Several elements read the same store without threading values through attributes. The same object works with `useJods()` in React or Preact, so you can move one component at a time.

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

## When another library fits better

Lit and FAST Element are stronger on ecosystem size, maturity, SSR tooling and ready-made component catalogs. Choose them when that depth matters more than a first-class shared store. Choose Stencil when you want a compiler-first workflow and JSX. Choose Hybrids or Atomico when their programming models fit your team. jods is young. Compare sizes and APIs in [Comparison](../comparison#web-components), then pick the trade-off you want.
