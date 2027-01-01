---
title: Referencia de Web Components
description: Reglas, detalles y casos límite de jods/element, jods/html y jods/h
---

# Referencia de Web Components

Los detalles. ¿Es tu primera vez? Empieza por [Crea Web Components](./web-components).

## Convenciones compartidas {#shared-idioms}

Valen para cada componente:

- **Archivos propios.** Mantén cada clase `JodsElement` en su propio archivo.
- **Orden de define.** Prefiere `MyEl.define("x-tag")` después del cuerpo de la clase (sin trampas de orden de registro). `define("x-tag", MyEl)` también funciona. Si registras dentro del cuerpo de la clase, coloca `static { this.define("x-tag"); }` **debajo** de `static props` y `static shadow`. Invertir ese orden rompe las props reactivas (y puede omitir shadow en nodos DOM que ya están en el documento). En desarrollo (`process.env.NODE_ENV !== "production"`), `jods/element` registra una advertencia. `MyEl.define(tag)` y `static { this.define(tag); }` devuelven el constructor de la subclase y no hacen nada si la etiqueta ya está registrada.
- **Punto de llamada de la plantilla.** Mantén una plantilla `jods/html` en un solo punto de llamada (una función o método) para que los pintados posteriores actualicen las zonas de inserción in situ. Dos plantillas que se ven idénticas en sitios distintos son plantillas distintas y remontan.

Stores compartidos para los ejemplos siguientes:

```js
// stores.ts
import { store, computed } from "jods";

export const counter = store({ count: 0 });

export const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});
todos.left = computed(
  () => todos.items.filter(item => !item.done).length
);
```

## `jods/html` {#html}

La opción por defecto: HTML en una plantilla. Consulta [Cuándo usar cuál](./web-components#when-to-use-which) para los tamaños.

```js
// counter-card.ts
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

`html` devuelve `{ strings, values }`. `JodsElement.render()` puede devolver ese resultado. El elemento lo monta en `this.root` mediante `Symbol.for("jods.render")`. `jods/element` y `jods/html` siguen siendo entradas independientes. Ninguno importa al otro.

Aun así puedes llamar a `render(container, result)` tú mismo. En la primera llamada, monta. Cuando se reutiliza el **mismo `TemplateStringsArray` del punto de llamada**, solo actualiza in situ las zonas de inserción que cambiaron. Los nodos del DOM, el foco, la selección y el estado de `<input>` se quedan. Consulta [Convenciones compartidas](#shared-idioms) para la regla de un solo punto de llamada.

Zonas de inserción:

| Sintaxis | Función |
| --- | --- |
| `` html`<p>${v}</p>` `` | Texto / hijo. Cadenas, números, `Node`, resultados `html` anidados, arrays anidados. Omite `null` / `undefined` / `false` / `true`, pero muestra `0`. |
| `` attr=${v} `` / `` attr="${v}" `` | Atributo de valor completo. `null` / `undefined` / `false` lo quitan; `true` asigna `""`. Un atributo `aria-` escribe `true` y `false` como `"true"` y `"false"`; `null` / `undefined` siguen quitándolo. |
| `` class="card ${active ? "on" : ""}" `` | Atributo parcial / con varios huecos. Segmentos estáticos + valores convertidos a string; `null` / `undefined` / `false` se convierten en `""`. También `style="width:${w}%"` y `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Atributo booleano. Un valor truthy asigna `""`; un valor falsy lo quita. |
| `` .value=${v} `` / `` .checked=${v} `` | Propiedad DOM, aplicada después de los hijos (`<select .value=${v}>`). `.value=` pone el valor del campo en cada render. Mientras un input tiene el foco y `.value=` es un número, jods conserva el texto escrito cuando ese texto sigue siendo el mismo número, así que `1.` se queda mientras el store es `1`. Un valor que no es un número sigue poniendo el valor del campo. Un campo vacío, también un `-` solo que el navegador guarda como vacío, se queda cuando el store es `NaN`, o cuando el store es `0` y el valor anterior del store era un número. Un valor distinto del store sustituye el campo, aunque siga con el foco. El blur no escribe nada. El siguiente render, cuando el campo ya no tiene el foco, muestra el valor del store. Revierte ediciones de usuario rechazadas en re-render conservando el foco, y deja el cursor detrás de la misma letra cuando cambia el texto. Un cursor al final se queda al final. Las formas de atributo (`value=${v}`) dejan las ediciones del usuario en paz. |
| `` @click=${fn} `` | Listener de evento. Una función nueva en cada `render()` no cuesta nada: el listener se queda y llama a la nueva. `null`, `undefined` o `false` lo quita. En un `<form>` sin `action` ni `method`, `@submit` también evita que la página se recargue; escribe `action=""` para conservar la recarga. |

Los arrays hijos se reconcilian **por posición**, salvo que la plantilla de la fila tenga un `key`. Pon `key=${id}` en el primer elemento de la fila y esta conserva sus nodos DOM al reordenar, insertar y borrar:

```js
html`<ul>
  ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` solo da identidad y nunca se escribe en el DOM. Las claves deben ser únicas dentro de un mismo hueco. Si se repiten, todas las filas se muestran, pero el texto escrito puede acabar en otra. La clave debe ser un único valor: escribe `` key=${`${a}-${b}`} ``, no `key="${a}-${b}"`, que queda como un atributo normal.

Desde la 5.0, un `key` también funciona en un elemento más adentro: con una clave nueva, jods crea de nuevo ese elemento, así que el texto escrito y su propio estado desaparecen. Antes de la 5.0, ahí es un atributo normal.

### Caveats de `jods/html` {#jodshtml-caveats}

- **Identidad del punto de llamada.** El parseo se cachea en el objeto `TemplateStringsArray`. Mantén la plantilla en un solo punto de llamada. Consulta [Convenciones compartidas](#shared-idioms).
- **Listas sin clave.** Los arrays hijos sin `key` mueven el contenido por índice. Añade `key=${id}` cuando las filas deban conservar su identidad al reordenar.
- **Filas que se mueven.** La fila que tiene el foco lo conserva, con su cursor: se queda en la página y las otras se mueven a su alrededor. Se mueven las menos filas posibles. En los navegadores sin `moveBefore()`, como Safari, los componentes de las filas que se mueven se desconectan y se conectan de nuevo, y un `<iframe>` se carga otra vez. Si una lista cambia de orden por sí sola y la página se desplaza con una fila, pon `overflow-anchor: none` en el elemento que se desplaza.
- **Renderizar dentro de un render.** Si el código de un componente llama a `render()` sobre un contenedor que se está renderizando, esa llamada se ejecuta cuando termina la actual. Si hay varias, solo cuenta la última.
- **Métodos de entrada.** Si `.value` cambia mientras alguien compone una palabra (japonés, chino), el navegador termina esa palabra.
- **El cursor en `type="email"`.** Cuando cambia `.value`, el cursor va al final, porque los navegadores no dicen dónde está en ese tipo de campo.
- **Elementos de texto crudo.** Los huecos entre las etiquetas de `<textarea>`, `<style>`, `<title>` y `<script>` no muestran nada. Escribe `value=${…}` en un `<textarea>` (antes de la 5.0, `.defaultValue=`), y `.textContent=${…}` en los demás.
- **Contenido de `<template>`.** Los huecos dentro de un `<template>` anidado no se recorren.
- **Marcadores de comentario.** Desde la 5.0, `jods/html` no deja ninguno en la página. `jods/html/hydrate` quita los marcadores del HTML del servidor en el primer recorrido y después tampoco deja ninguno.
- **Solo navegador.** `render` necesita `document`.
- **Trusted Types.** El montaje asigna `innerHTML` en un `<template>`. Un CSP de Trusted Types debe permitir esa asignación (o una política que pueda producir el markup).
- **Contenedores vaciados.** Si otra cosa llama a `container.replaceChildren()` o asigna `innerHTML = ""`, el siguiente `render` con la misma plantilla remonta en lugar de actualizar nodos desconectados.

## `jods/h` {#h}

Más pequeño que `jods/html`, y da más trabajo al escribir: creas los elementos en `build()` y los cambias en `render()`. Consulta [Cuándo usar cuál](./web-components#when-to-use-which) para los tamaños. Mantén las clases en sus propios archivos ([Convenciones compartidas](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  declare b: HTMLElement;

  // Se ejecuta una vez, así que los botones conservan el foco.
  build(root: HTMLElement | ShadowRoot) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      this.b,
      " ",
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` puede devolver un `Node` o `Node[]`. El elemento monta ese valor en `this.root` con `replaceChildren(...)`. `null` / `false` vacían los hijos. Devolver `undefined` (el valor por defecto de un `render()` imperativo) deja el DOM como lo mutó `render()`. Devolver un árbol `h(...)` nuevo remonta esos nodos, así que conserva `<input>` / `<textarea>` / `<select>` con foco en `build(root)` y parchéalos en `render()`, o usa `jods/html`. Devolver `Node` / `Node[]` también reemplaza los nodos de estilo que `build(root)` añadió. Usa `adoptedStyleSheets`, o devuelve el nodo de estilo en el array.

`h(tag, props?, ...children)`:

- Pasa `null` en `props` cuando solo tienes hijos: `h("div", null, "hi")`.
- Las claves `on*` con valor función llaman a `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Usa nombres de evento en minúsculas (`onclick`, no `onClick`).
- Las claves que empiezan por `"."` asignan una propiedad DOM **después** de anexar los hijos, así que `h("select", { ".value": "b" }, optionA, optionB)` funciona.
- El resto de claves son atributos HTML: `null` / `undefined` / `false` quitan el atributo; `true` asigna `""`; en otro caso `String(value)`. Una clave `aria-` escribe `true` y `false` como `"true"` y `"false"`; `null` / `undefined` siguen quitándolo. `style` es un atributo string (`style: "color:red"`), no un objeto de estilos.
- Hijos: se omiten `null` / `undefined` / `false` / `true` (así `cond && h(...)` no renderiza nada). Los arrays se aplanan a cualquier profundidad. Los `Node`s se anexan tal cual. Otros primitivos se convierten en nodos de texto.

`jods/h` crea **solo elementos HTML**. Para SVG, usa `jods/html` o `document.createElementNS`. No pases cadenas no confiables a `onclick` o `.innerHTML`. Pon el texto de usuario en hijos / `textContent`.

## `jods/element` plano {#element}

El mismo contador con DOM crudo y sin ayudante de markup. `build(root)` corre **una vez** por instancia; los listeners viven en los botones; cachea el `<b>`. Registro: [Convenciones compartidas](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root: HTMLElement | ShadowRoot) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

## `static props` {#static-props}

Declara props por instancia con un objeto plano de valores por defecto. Los tipos salen de `typeof` sobre cada default. Las claves primitivas se convierten en propiedades reactivas de instancia y atributos observados en kebab-case. Las claves de tipo objeto, `null`, `undefined` y función se quedan solo en JS. Úsalo para pasar props de padre a hijo.

```js
// badge-card.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XBadge extends JodsElement {
  static shadow = true;
  static props = {
    count: 0,
    items: [],
    onSelect: () => {},
    label: "",
    maxItems: 10,
    disabled: false,
    user: null,
  };

  render({ label, maxItems }) {
    return html`${label} (${maxItems})`;
  }
}
XBadge.define("x-badge");
```

Tres formas de pasar props:

1. **Atributos HTML declarativos** (solo cadenas y primitivos): `<x-badge label="Orders" max-items="20"></x-badge>`
2. **Binding de padre a hijo** en `jods/html` (``.prop=${value}``) y `jods/h` (`h("x-badge", { label, maxItems, ".user": user })`)
3. **Asignación directa de propiedades JS** tras `createElement` / `querySelector` (también funciona para objetos, arrays y funciones):

```js
const badge = document.createElement("x-badge") as XBadge;
// or: const badge = document.querySelector<XBadge>("x-badge");
badge.label = "Orders";
badge.maxItems = 20;
badge.user = { name: "Pip Hazel" };
badge.onSelect = id => console.log(id);
```

En TypeScript, `render({ label }: typeof XBadge.props)` es todo lo que un componente necesita para sí mismo. Si otro código asigna sus props, como arriba, añade dos líneas debajo de la clase. Dan sus tipos a `badge.label` y `this.label`, así que no necesitas campos `declare`:

```ts
export class XBadge extends JodsElement {
  static props = {
    label: "",
    maxItems: 10,
    user: null as { name: string } | null,
    onSelect: (_id: number): void => {},
  };
  render({ label, user }: Props) {
    return html`${label}: ${user?.name}`;
  }
}

type Props = typeof XBadge.props;
export interface XBadge extends Props {}
```

Los valores por defecto llevan los tipos, así que escríbelos en listas, objetos y funciones. Si usas typescript-eslint, desactiva `no-unsafe-declaration-merging` y `no-empty-object-type` en los archivos que hacen esto.

Desde la 4.6 hay una forma más corta para una clase que extiende `JodsElement` directamente. No necesita líneas debajo de la clase ni una excepción de lint:

```ts
export class XBadge extends JodsElement<typeof XBadge.props> {
  static props = { label: "", maxItems: 10 };
  render({ label }: XBadge) {
    return html`${label}`;
  }
}
```

En JavaScript con comprobación de tipos (`// @ts-check`), escríbelo como comentario encima de la clase: `/** @extends {JodsElement<typeof XBadge.props>} */`.

¿TypeScript dice "Base constructor return type 'never'"? Entonces una prop tiene el nombre de una propiedad del navegador pero otro tipo, como `hidden: ""`. Con `title: 5` no hay mensaje, pero `this.title` tiene el tipo `never`. Dale otro nombre a la prop.

Con las dos formas, `document.querySelector("x-badge")` conoce el tipo si añades la etiqueta a `HTMLElementTagNameMap`:

```ts
declare global {
  interface HTMLElementTagNameMap {
    "x-badge": XBadge;
  }
}
```

Coerción para primitivos observados:

| Tipo por defecto | Comportamiento del atributo |
| --- | --- |
| `string` | Observado. Si falta el atributo, se conserva el default. |
| `number` | Observado. `null`, `""` y `NaN` caen al default. `"0"`, `"-5"` y `"3.14"` se convierten con `Number`. |
| `boolean` | Presencia HTML. Presente significa `true`, incluido `disabled="false"`. Ausente significa `false`. |

El atributo de `maxItems` es `max-items`. Escrito como `maxItems="20"` también funciona.

Asignar `el.maxItems = 20` o `el.user = next` omite no-ops de `Object.is` y llama a `update()`. Los atributos no se reflejan por defecto. Las escrituras JS se quedan fuera del DOM.

Caveat del booleano por defecto `true`: quitar el atributo da `false`, aunque el default fuera `true`. Ese es el comportamiento estándar de presencia HTML.

Los defaults de array y objeto se comparten por referencia entre instancias. `static props` es una bolsa superficial de primitivos. Reemplaza arrays y objetos. La mutación in situ como `.push()` no llama a `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

Esto vale para la lista por defecto. Con una lista que viene de un store es distinto: cámbiala directamente con `this.items.push(x)`.

Para colecciones mutables o estado reactivo por instancia, prefiere `store()`:

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XList extends JodsElement {
  state = store({ items: [] });
  render({ state }) {
    return html`${state.items.join(",")}`;
  }
}
XList.define("x-list");
```

<details>
<summary>Casos límite y reglas</summary>

- Las propiedades propias previas al upgrade (`el.items = [...]` antes de `customElements.define()`) se rescatan al conectar.
- Una asignación de propiedad JS antes de connect gana sobre el default.
- Los atributos HTML iniciales se leen antes del primer pintado. Connect sigue pintando una vez.
- En desarrollo, los defaults de objeto plano y array en `static props` se congelan en profundidad, y `jods/element` advierte una vez por default mutable. Los objetos y arrays anidados también se congelan. Los proxies de `store()`, callbacks e instancias de clase (`Date`, `Map`, `Set`, nodos DOM, clases personalizadas) no se tocan. Node y los bundlers cargan `dist/element.dev.js` mediante la condición de exportación `development`. El `jods/element` de producción se queda limpio.
- Una subclase sin su propio `static props` hereda el objeto del padre. Una subclase que declara `static props` lo sustituye. Extiende con spread del padre: `static props = { ...Parent.props, extra: "" }`.
- Si la subclase ya define un getter o setter para una clave, `JodsElement` deja ese accessor en paz.
- Evita nombres built-in de `HTMLElement` como `id`, `title` y `hidden`.
- Ejemplo de defaults compartidos congelados en desarrollo:

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render({ items }) {
    return html`${items.join(",")}`;
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

## Widgets con Shadow DOM {#shadow}

Usa **Shadow DOM** (`static shadow = true`) cuando necesites encapsulación sin choques para widgets embebibles o portables. Los estilos con alcance se quedan dentro. Prefiere archivos `.css` reales sobre cadenas `<style>` inline.

`static styles` acepta texto CSS, un `CSSStyleSheet` (por ejemplo de `import sheet from "./x.css" with { type: "css" }`) o una lista: `static styles = [baseStyles, counterStyles]`. Los elementos con el mismo texto comparten una hoja de estilos. `@import` dentro del texto no funciona: es una regla del navegador. Una subclase añade estilos a los de su base con `static styles = [Base.styles ?? "", more]`, también si la base no tiene ninguno. En TypeScript, escribe `static styles: any = …` en la subclase. No escribas `...Base.styles`: eso separa un texto en letras. El navegador quita estos estilos si mueves un elemento a otro documento, como un iframe.

`true` significa `{ mode: "open" }`. Pasa un `ShadowRootInit` completo para modo closed. Se reutiliza un `shadowRoot` existente (shadow DOM declarativo).

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import counterStyles from "./counter.css?inline";

class XCounter extends JodsElement {
  static shadow = true;
  static styles = counterStyles;
  build(root: HTMLElement | ShadowRoot) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

### Vite `?url` + `<link rel="stylesheet">`

Importa la URL hasheada del asset y renderiza un `<link>` dentro del shadow root. La hoja de estilos se queda como un archivo `.css` separado e independientemente cacheable.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import stylesUrl from "./widget.css?url";

class XWidget extends JodsElement {
  static shadow = true;
  render() {
    return html`
      <link rel="stylesheet" href=${stylesUrl} />
      <p part="label">Hello</p>
    `;
  }
}
XWidget.define("x-widget");
```

Para theming intencional a través de un límite shadow, usa propiedades personalizadas CSS (`--var` en el host o un ancestro) y `::part()` para superficies internas seleccionadas. Consulta [Qué se encapsula](#what-gets-encapsulated).

## Qué se encapsula {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| El CSS de la página entra | sí | no (salvo `::part` / `::slotted`) |
| Tus estilos se filtran hacia fuera | sí | no |
| `document.querySelector` encuentra hijos | sí | no |
| Hijos existentes / slots | fácil | usa `<slot>` |
| Retargeting de `target` en eventos | no | sí. Escucha en nodos dentro de `root`, o lee `event.composedPath()[0]` |

`JodsElement` encapsula solo el **ciclo de vida**, no el estado ni los estilos. Un `const counter = store(...)` a nivel de módulo lo comparten todas las instancias. Para estado por instancia, haz del store un campo de la clase en su propio archivo:

```js
// x-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render({ state }) {
    return html`${state.count}`;
  }
}
XCounter.define("x-counter");
```

Los campos normales de clase como `open = false` no son reactivos. Pon el valor en un store con `state = store({ open: false })`. O llama a `this.update()` después de cada cambio en un campo normal. Para temporizadores, nodos en caché y otra contabilidad que no debe volver a renderizar, usa `_field` o `#field`. `jods/element` avisa de esto solo en builds de desarrollo. El aviso aparece solo si `render()` leyó un campo de clase propio de un `JodsElement`, después asignaste un valor a ese campo y no hubo un nuevo render. Aparece una vez por clase y campo. Los cambios in situ no generan aviso. Por ejemplo, `this.items.push(x)` y `this.draft.text = "hi"`. Los builds de producción eliminan ese aviso, así que añade 0 B. Ejemplo para `XToggle.open` en `<x-toggle>`:

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

Ver [Crea Web Components](./web-components#own-fields-not-reactive) y [Avisos en desarrollo](../api-reference#development-hints).

## Ciclo de vida

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

Desde la 4.6, `onrender()` se ejecuta justo después de cada render, antes de que el navegador pinte. Se omite si `render()` lanza un error, un error en él se registra en la consola, y un bucle de escrituras en el store se detiene tras 8 renders. [Ejemplo](./web-components#after-render).

## Varios stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    return html`${counter.count} / ${todos.left}`;
  }
}
Summary.define("x-summary");
```

`render()` hace auto-seguimiento de cada store de jods que lee. Cada store rastrea dependencias
finas de ese pintado (y de renders posteriores), así que las claves no leídas no
vuelven a pintar. Un cambio en una clave leída de cualquiera de los stores programa un re-render.

Un campo `stores = [counter, todos]` sigue funcionando. Úsalo para stores personalizados con `subscribe()`, o cuando un store deba
volver a pintar aunque un `render()` concreto no lo lea.

:::note ⚠️ Caveats del auto-seguimiento

- `json(store)` y `store.getState()` dentro de `render()` leen todo el store, así que el elemento se renderiza tras cada cambio. Antes de la 5.0 no se siguen: declara ahí `store` o `stores`.
- Si `render()` lanza antes de cualquier lectura de store, el elemento aún no se ha suscrito y no se recuperará automáticamente con escrituras posteriores al store hasta que llames a `update()` o cambie un atributo observado.
- Un read-modify-write dentro de `render()` (como `telemetry.renders += 1`) lee la clave y suscribe el elemento a su propia escritura, así que mantén las escrituras en manejadores de eventos o contadores locales.
- `update()` y los atributos observados durante el pintado de connect no programan otro pintado. Una escritura a un store de jods durante el primer pintado de connect tampoco vuelve a pintar (la pantalla puede quedarse detrás de ese store). Prefiere escribir desde manejadores de eventos. Un store personalizado que notifica durante `subscribe()` y se escribe durante el primer pintado de connect hace un follow-up para que la pantalla coincida. Una reconexión o un pintado posterior que escribe un store que lee hace un follow-up una vez. El tope de spin de 8 sigue deteniendo un `render()` posterior que sigue llamando a `update()`.

:::

## Recetas

Estas se quedan en tu componente, no en `jods/element`.

### Programación con `requestAnimationFrame`

Por defecto, los renders se agrupan en una microtarea. Sobrescribe `update()` para esperar al siguiente frame, por ejemplo en una interfaz ligada al scroll. Es un método público, y llamar a `super.update()` mantiene el seguimiento y la limpieza:

```js
// in a subclass
update() {
  this.frame ||= requestAnimationFrame(() => {
    this.frame = 0;
    super.update();
  });
}
```

### Limpieza con `AbortSignal`

`this.signal` es un `AbortSignal` acotado a la conexión. `JodsElement` crea el controller de forma perezosa en la primera lectura mientras el elemento está conectado, lo aborta al desconectar, justo después de `ondisconnect()` y devuelve una señal nueva al reconectar. Pásalo a `addEventListener`, `fetch`, `scheduler.postTask` o `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Lee `this.signal` en `onconnect()` o en un manejador de eventos. Una lectura antes de conectar, dentro de `build()` o después de desconectar devuelve una señal ya abortada y registra un aviso de desarrollo (se elimina en builds de producción). Una clave `signal` en `static props` lo reemplaza, pero TypeScript ya no permite que una subclase declare un miembro con ese nombre. Asignar `this.signal = ...` lanza un error, porque es de solo lectura. Mantén cada clase `JodsElement` en su propio archivo.

### `ElementInternals` (asociado a formularios)

```js
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XScore extends JodsElement {
  static formAssociated = true;
  build() {
    this.internals = this.attachInternals();
  }
  render() {
    this.internals.setFormValue(String(counter.count));
  }
}
```

### Props vía getters / setters

Prefiere `static props` para el caso común. Usa accessors manuales cuando necesites coerción personalizada o reflexión de atributos.

`attributeChangedCallback` ya llama a `update()`. Espeja atributos con setters:

```js
class XLabel extends JodsElement {
  static observedAttributes = ["caption"];
  get caption() {
    return this.getAttribute("caption") || "";
  }
  set caption(v) {
    this.setAttribute("caption", v); // → attributeChangedCallback → update()
  }
  render() {
    this.textContent = this.caption;
  }
}
```

Para props que no son atributos, llama tú mismo a `this.update()` desde el setter.

### Shadow DOM declarativo (DSD)

Si el host ya tiene un `shadowRoot` (de SSR / `<template shadowrootmode="open">`), `JodsElement` lo reutiliza y no llama a `attachShadow` de nuevo. Pon el markup en esa plantilla. `build(root)` sigue corriendo una vez para cablear listeners y cachear nodos.

Establece `static shadow = true` cuando pretendas renderizar en ese shadow root. En desarrollo (`process.env.NODE_ENV !== "production"`), si `connectedCallback` encuentra un `shadowRoot` abierto y `static shadow` no está definido, `jods/element` advierte que `render()` apunta al Light DOM mientras el Shadow DOM declarativo lo oculta. Las builds de producción eliminan la advertencia.

### HTML de un servidor {#static-hydrate}

**¿El HTML ya es correcto y solo cambias partes? Entonces no necesitas esta opción.** Cambia los elementos que ya están. Conservan el foco y sus listeners:

```js
class NavLinks extends JodsElement {
  render() {
    for (const link of this.querySelectorAll("a")) {
      link.ariaCurrent = link.getAttribute("href") === site.page ? "page" : null;
    }
  }
}
NavLinks.define("nav-links");
```

`static hydrate = true` es para el otro caso: `render()` devuelve una plantilla `html` de `jods/html/hydrate` y el servidor ya escribió markup que coincide. En la primera conexión, jods adopta esos nodos in situ, conecta los manejadores `@event` y escribe los valores actuales en los huecos existentes. Las actualizaciones posteriores parchean los mismos nodos, así que el foco en un botón o campo se mantiene. Importa `html` desde `jods/html` cuando la app no hidrata: esa entrada sigue siendo el valor por defecto más pequeño.

Si el HTML del servidor no coincide con la estructura de la plantilla, jods lo reemplaza con un render fresco para que los controles sigan funcionando. En desarrollo avisa que el HTML no coincidió. Se comparan los elementos y los textos fijos. Los espacios y los comentarios pueden ser distintos: la página recibe los de la plantilla. Tampoco se compara lo que otro componente dibujó dentro de sí mismo. Los atributos fijos no se comparan. ¿Uno puede ser distinto en el navegador? Entonces hazlo un valor, como `?disabled=${!ready}`.

Un `render()` que devuelve un `Node` sigue conservando el HTML del servidor hasta el primer cambio, porque no hay plantilla que adoptar.

Con esta opción, `onrender()` (desde la 4.6) se ejecuta la primera vez antes de `onconnect()`. Tras una adopción correcta ve el HTML hidratado.

**Las reglas exactas.** En la primera conexión, cuando el root de renderizado ya tiene un `firstElementChild` antes de que corra `build()` y la conexión no está sucia, `render()` se ejecuta para que el auto-seguimiento registre lecturas del store. Si devuelve un resultado `html`, jods intenta adoptar los nodos existentes. Los shells vacíos solo con espacios en blanco siguen renderizando de inmediato, incluso si `build()` añade un hijo. Los atributos del parser y de `innerHTML` no ensucian la hidratación. Las escrituras de props antes de conectar, `setAttribute()` programático y cualquier reconexión omiten la adopción y confirman DOM fresco. Un `onconnect()` solo de listeners mantiene el árbol adoptado. Las escrituras al store, a props o `setAttribute()` dentro de `onconnect()` actualizan el árbol adoptado in situ. Sin `static hydrate = true`, la conexión sigue reemplazando el markup estático de inmediato.

Light DOM:

```html
<counter-el><b>0</b></counter-el>
```

```js
import { html } from "jods/html/hydrate";

class CounterEl extends JodsElement {
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Shadow DOM declarativo abierto (combínalo con `static shadow = true`):

```html
<counter-el>
  <template shadowrootmode="open"><b>0</b></template>
</counter-el>
```

```js
import { html } from "jods/html/hydrate";

class CounterEl extends JodsElement {
  static shadow = true;
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Advertencias:

- La adopción compara nombres de etiqueta y posiciones de hueco. Elementos de más o de menos cuentan como desajuste y se pasa a un render fresco.
- Los atributos estáticos de la plantilla, como `class="live"`, no se reescriben al adoptar. El HTML del servidor debe usar ya los mismos atributos estáticos.
- Los valores tecleados en campos de formulario antes del upgrade pueden sobrescribirse cuando la hidratación escribe `.value` desde el store. Guarda lo tecleado en el store, o lee el campo vivo en `render()`.
- La adopción corre solo en la primera conexión. Una reconexión confirma el estado actual. Si los nodos adoptados siguen en el root, ese commit los parchea in situ.
- Un `onconnect()` solo de listeners mantiene el DOM SSR adoptado.

## Interop con Lit {#lit}

```js
import { LitElement, html } from "lit";

class LitCounter extends LitElement {
  connectedCallback() {
    super.connectedCallback();
    this.stop = counter.subscribe(() => this.requestUpdate());
  }
  disconnectedCallback() {
    this.stop?.();
    super.disconnectedCallback();
  }
  render() {
    return html`<button @click=${() => counter.count++}>${counter.count}</button>`;
  }
}
```

## Sigue siendo tu trabajo

- Lee el store en `render()`, por ejemplo `counter.count`. `subscribe()` no pasa argumentos (desde la 5.0). Una función que no lee nada se ejecuta tras cada cambio.
- Las dependencias se **vuelven a rastrear en cada notificación** (y en cada pintado de `JodsElement`). Las claves que empiezas a leer tras un cambio de condición se rastrean en esa pasada, y las claves que dejas de leer ya no notifican a ese suscriptor.
- Parchea nodos en `render()`, devuelve `html\`...\``, o devuelve un `Node` / `Node[]` de `h(...)`. No reasignes `innerHTML` (pierdes foco / estado de input). Prefiere actualizaciones de lista con clave a vaciar hijos. Devolver `undefined` conserva un pintado imperativo. Devolver `null` / `false` vacía `this.root`. Devolver `Node` / `Node[]` reemplaza los nodos de estilo de `build(root)`; usa `adoptedStyleSheets` o devuelve el nodo de estilo en el array.
- Pon el texto de usuario en `textContent`, nunca como HTML.
- En shadow DOM, escucha en nodos dentro de `root`, no en el host (`event.target` se retargetea).
- Llama a `this.update()` desde setters de propiedades personalizadas. Los setters de `static props` y los atributos observados ya lo hacen.

Un `render()` que lanza se captura y se registra con `console.error`. Corrige el bug. Si lanzó antes de cualquier lectura de store, llama a `update()` (o cambia un atributo observado) para que el elemento pueda suscribirse y pintar de nuevo. Los casos límite de timing del pintado de connect viven bajo [Caveats del auto-seguimiento](#several-stores).

## `HTMLElement` plano {#html-element}

Receta mínima (~15 líneas). Tú controlas el guard de build y el batching. No usa `jods/element`.

```js
class XCounter extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `<button id="dec">-</button><b></b><button id="inc">+</button>`;
      this.querySelector("#inc").onclick = () => counter.count++;
      this.querySelector("#dec").onclick = () => counter.count--;
    }
    this.stop = counter.subscribe(() => this.render());
  }
  disconnectedCallback() {
    this.stop?.();
  }
  render() {
    this.querySelector("b").textContent = counter.count;
  }
}
customElements.define("x-counter", XCounter);
```

`subscribe()` hace callback de inmediato, así que el primer render es síncrono. El batching (fusionar varias mutaciones en un render) es algo que añadirías tú con `queueMicrotask`.
