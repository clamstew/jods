# Usar jods con Web Components

> Elementos personalizados simples con un store de jods. Sin ayudante, con JodsElement o con shadow

`JodsElement` es una base delgada para custom elements: construye una vez, hace auto-seguimiento de las lecturas de store en `render()`, y vuelve a pintar cuando esos stores cambian. Un store de jods sigue siendo un objeto plano que mutas (`counter.count++`). Sin hooks ni compilador.

**En esta página**

1. [Tutorial](#tutorial) - tres rutas de markup (`jods/html`, `jods/h`, `jods/element` plano)
2. [Props y listas](#props-and-lists) - `static props`, listas con clave, cuándo usar cuál
3. [Estilos y shadow](#styling) - apps en Light DOM, widgets en Shadow DOM, encapsulación
4. [Referencia](#reference) - ciclo de vida, hidratación static-first, DSD, Lit, `HTMLElement` plano

Lo que `JodsElement` hace por ti en cada ruta:

- **construcción única**: `build(root)` solo en la primera conexión (los movimientos / reconexiones la omiten)
- **auto-seguimiento**: `render()` registra las lecturas de stores de jods y vuelve a pintar cuando esos stores cambian. No hace falta declarar `store` / `stores`.
- **suscripción / cancelación**: cableada en `connectedCallback` / `disconnectedCallback`. Las declaraciones explícitas `store` / `stores` siguen admitidas para stores personalizados y para stores que deben volver a pintar aunque un renderizado concreto no los lea.
- **agrupamiento**: las notificaciones del store pasan por `update()`, y varias escrituras síncronas o atributos observados se fusionan en un renderizado de microtarea.

Usa `onconnect` / `ondisconnect` para recursos externos (listeners de window, temporizadores), no para configurar el DOM. Prefiere `this.signal` en `onconnect()` para que esos listeners y las llamadas `fetch()` se aborten solas al desconectar.

## Tutorial {#tutorial}

La documentación orientada a humanos empieza por el HTML familiar:

1. `jods/html` - recomendado / plantillas etiquetadas al estilo Lit
2. `jods/h` - sustitución más pequeña para bundles mínimos y agentes de código
3. `jods/element` plano - enlaces DOM manuales, sin ayudante de markup

Los tamaños gzip exactos viven una sola vez en [Cuándo usar cuál](#when-to-use-which) (y [Tamaño del bundle](https://jods.run/es/bundle-size.md)). Shadow DOM, `static props` y `jods/list` cubren encapsulación, props de padre a hijo y filas con clave. El `HTMLElement` plano queda en [Referencia](#reference).

### Convenciones compartidas {#shared-idioms}

Decláralas una vez y reutilízalas en todas partes:

- **Archivos propios.** Mantén cada clase `JodsElement` en su propio archivo.
- **Orden de define.** Prefiere `MyEl.define("x-tag")` después del cuerpo de la clase (sin trampas de orden de registro). `define("x-tag", MyEl)` también funciona. Si registras dentro del cuerpo de la clase, coloca `static { this.define("x-tag"); }` **debajo** de `static props` y `static shadow`. Invertir ese orden rompe las props reactivas (y puede omitir shadow en nodos DOM que ya están en el documento). En desarrollo (`process.env.NODE_ENV !== "production"`), `jods/element` registra una advertencia; en producción se queda en **0 B**. `MyEl.define(tag)` y `static { this.define(tag); }` devuelven el constructor de la subclase y no hacen nada si la etiqueta ya está registrada.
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
  () => todos.items.filter((item) => !item.done).length
);
```

### 1. `jods/html` {#jodshtml-tagged-templates-293-kb-gzip}

Valor predeterminado recomendado para humanos. Plantillas etiquetadas al estilo Lit. Consulta [Cuándo usar cuál](#when-to-use-which) para los tamaños.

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
| `` html`<p>${v}</p>` `` | Texto / hijo. Cadenas, números, `Node`, resultados `html` anidados, arrays anidados. Omite `null` / `undefined` / `false` / `true`. |
| `` attr=${v} `` / `` attr="${v}" `` | Atributo de valor completo. `null` / `undefined` / `false` lo quitan; `true` asigna `""`. |
| `` class="card ${active ? "on" : ""}" `` | Atributo parcial / con varios huecos. Segmentos estáticos + valores convertidos a string; `null` / `undefined` / `false` se convierten en `""`. También `style="width:${w}%"` y `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Atributo booleano. Un valor truthy asigna `""`; un valor falsy lo quita. |
| `` .value=${v} `` / `` .checked=${v} `` | Propiedad DOM, aplicada después de los hijos (`<select .value=${v}>`). Revierte ediciones de usuario rechazadas en re-render conservando el foco. Las formas de atributo (`value=${v}`) dejan las ediciones del usuario en paz. |
| `` @click=${fn} `` | Listener de evento. Se intercambia cuando cambia la identidad de la función; se quita con `null` / `undefined` / `false`; no hace nada cuando se pasa la misma referencia de nuevo. |

Los arrays hijos se reconcilian **por posición**, salvo que la plantilla de la fila tenga un `key`. Pon `key=${id}` en el primer elemento de la fila y esta conserva sus nodos DOM al reordenar, insertar y borrar:

```js
html`<ul>
  ${todos.items.map((item) => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` solo da identidad y nunca se escribe en el DOM. Las claves deben ser únicas dentro de un mismo hueco. Si se repiten, todas las filas se muestran, pero solo la primera conserva sus nodos y las demás se vuelven a crear. La clave debe ser un único valor: escribe `` key=${`${a}-${b}`} ``, no `key="${a}-${b}"`, que queda como un atributo normal. Un `key` en cualquier otro elemento también es un atributo normal.

#### Caveats de `jods/html` {#jodshtml-caveats}

- **Identidad del punto de llamada.** El parseo se cachea en el objeto `TemplateStringsArray`. Mantén la plantilla en un solo punto de llamada. Consulta [Convenciones compartidas](#shared-idioms).
- **Listas sin clave.** Los arrays hijos sin `key` mueven el contenido por índice. Añade `key=${id}` cuando las filas deban conservar su identidad al reordenar.
- **Foco en filas que se mueven.** Al reordenar se usa `moveBefore()` donde el navegador lo tiene, y así se conserva el foco. Los demás navegadores usan `insertBefore()`, y un input con foco dentro de una fila movida lo pierde (su valor se conserva). `reconcileList` restaura el foco por sí mismo.
- **Elementos de texto crudo.** Los huecos dentro de `<textarea>`, `<style>`, `<title>` y `<script>` no son fiables. Esos elementos tratan el markup como texto. Usa `.value` / `textContent` en su lugar.
- **Contenido de `<template>`.** Los huecos dentro de un `<template>` anidado no se recorren.
- **Marcadores de comentario.** Los huecos hijos dejan marcadores de comentario nonce en el DOM vivo (`innerHTML` los mostrará). Los marcadores internos de comentario y atributo usan un nonce por carga para que comentarios estáticos como `<!--j#0-->` no colisionen.
- **Solo navegador.** `render` necesita `document`.
- **Trusted Types.** El montaje asigna `innerHTML` en un `<template>`. Un CSP de Trusted Types debe permitir esa asignación (o una política que pueda producir el markup).
- **Contenedores vaciados.** Si otra cosa llama a `container.replaceChildren()` o asigna `innerHTML = ""`, el siguiente `render` con la misma plantilla remonta en lugar de actualizar nodos desconectados.

### 2. `jods/h` {#jodsh-hyperscript-401-b-gzip}

Sustitución más pequeña cuando tú o un agente de código quieren el bundle más pequeño posible. Consulta [Cuándo usar cuál](#when-to-use-which) para los tamaños. Mantén las clases en sus propios archivos ([Convenciones compartidas](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return [
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      h("b", null, String(counter.count)),
      " ",
      h("button", { onclick: () => counter.count++ }, "+"),
    ];
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` puede devolver un `Node` o `Node[]`. El elemento monta ese valor en `this.root` con `replaceChildren(...)`. `null` / `false` vacían los hijos. Devolver `undefined` (el valor por defecto de un `render()` imperativo) deja el DOM como lo mutó `render()`. Devolver un árbol `h(...)` nuevo remonta esos nodos, así que conserva `<input>` / `<textarea>` / `<select>` con foco en `build(root)` y parchéalos en `render()`, o usa `jods/html`. Devolver `Node` / `Node[]` también reemplaza los nodos de estilo que `build(root)` añadió. Usa `adoptedStyleSheets`, o devuelve el nodo de estilo en el array.

`h(tag, props?, ...children)`:

- Pasa `null` en `props` cuando solo tienes hijos: `h("div", null, "hi")`.
- Las claves `on*` con valor función llaman a `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Usa nombres de evento en minúsculas (`onclick`, no `onClick`).
- Las claves que empiezan por `"."` asignan una propiedad DOM **después** de anexar los hijos, así que `h("select", { ".value": "b" }, optionA, optionB)` funciona.
- El resto de claves son atributos HTML: `null` / `undefined` / `false` quitan el atributo; `true` asigna `""`; en otro caso `String(value)`. `style` es un atributo string (`style: "color:red"`), no un objeto de estilos.
- Hijos: se omiten `null` / `undefined` / `false` / `true` (así `cond && h(...)` no renderiza nada). Los arrays se aplanan a cualquier profundidad. Los `Node`s se anexan tal cual. Otros primitivos se convierten en nodos de texto.

`jods/h` crea **solo elementos HTML**. Para SVG, usa `jods/html` o `document.createElementNS`. No pases cadenas no confiables a `onclick` o `.innerHTML`. Pon el texto de usuario en hijos / `textContent`.

### 3. `jods/element` plano {#2-jodselement}

El mismo contador con DOM crudo y sin ayudante de markup. `build(root)` corre **una vez** por instancia; los listeners viven en los botones; cachea el `<b>`. Registro: [Convenciones compartidas](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root) {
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

## Props y listas {#props-and-lists}

Props de padre a hijo, filas con clave que conservan identidad DOM y foco, y una hoja de tamaños.

### `static props` {#4-static-props}

Declara props por instancia con un objeto plano de valores por defecto. Los tipos salen de `typeof` sobre cada default. Las claves primitivas se convierten en propiedades reactivas de instancia y atributos observados en kebab-case. Las claves de tipo objeto, `null`, `undefined` y función se quedan solo en JS. Úsalo para pasar props de padre a hijo.

```js
// badge-card.ts
import { JodsElement } from "jods/element";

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

  render() {
    this.root.textContent = `${this.label} (${this.maxItems})`;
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
badge.onSelect = (id) => console.log(id);
```

En TypeScript, añade campos `declare` coincidentes en la subclase (`declare label: string`). Las propiedades directas coinciden con elementos nativos, así que los bindings de arriba se sienten naturales.

Coerción para primitivos observados:

| Tipo por defecto | Comportamiento del atributo |
| --- | --- |
| `string` | Observado. Si falta el atributo, se conserva el default. |
| `number` | Observado. `null`, `""` y `NaN` caen al default. `"0"`, `"-5"` y `"3.14"` se convierten con `Number`. |
| `boolean` | Presencia HTML. Presente significa `true`, incluido `disabled="false"`. Ausente significa `false`. |

Asignar `el.maxItems = 20` o `el.user = next` omite no-ops de `Object.is` y llama a `update()`. Los atributos no se reflejan por defecto. Las escrituras JS se quedan fuera del DOM.

Caveat del booleano por defecto `true`: quitar el atributo da `false`, aunque el default fuera `true`. Ese es el comportamiento estándar de presencia HTML.

Los defaults de array y objeto se comparten por referencia entre instancias. `static props` es una bolsa superficial de primitivos. Reemplaza arrays y objetos. La mutación in situ como `.push()` no llama a `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

Para colecciones mutables o estado reactivo por instancia, prefiere `store()`:

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

class XList extends JodsElement {
  state = store({ items: [] });
  render() {
    this.root.textContent = this.state.items.join(",");
  }
}
XList.define("x-list");
```

<details>
<summary>Casos límite y reglas</summary>

- Las propiedades propias previas al upgrade (`el.items = [...]` antes de `customElements.define()`) se rescatan al conectar.
- Una asignación de propiedad JS antes de connect gana sobre el default.
- Los atributos HTML iniciales se leen antes del primer pintado. Connect sigue pintando una vez.
- En desarrollo, los defaults de objeto plano y array en `static props` se congelan en profundidad, y `jods/element` advierte una vez por default mutable. Los objetos y arrays anidados también se congelan. Los proxies de `store()`, callbacks e instancias de clase (`Date`, `Map`, `Set`, nodos DOM, clases personalizadas) no se tocan. Node y los bundlers cargan `dist/element.dev.js` mediante la condición de exportación `development`. El `jods/element` de producción se queda limpio (**0 B**).
- Una subclase sin su propio `static props` hereda el objeto del padre. Una subclase que declara `static props` lo sustituye. Extiende con spread del padre: `static props = { ...Parent.props, extra: "" }`.
- Si la subclase ya define un getter o setter para una clave, `JodsElement` deja ese accessor en paz.
- Evita nombres built-in de `HTMLElement` como `id`, `title` y `hidden`.
- Ejemplo de defaults compartidos congelados en desarrollo:

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render() {
    this.root.textContent = this.items.join(",");
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

### Listas e inputs {#lists-and-inputs}

En `jods/html`, empieza con [`key=${id}` en la fila](#jodshtml-tagged-templates-293-kb-gzip). Usa `jods/list` con `jods/h` o con nodos creados a mano, o cuando necesites que restaure el foco en todos los navegadores.

Las listas con clave reutilizan nodos de fila por id para que un `<input>` dentro de una fila conserve el foco ante reordenación, inserción y borrado. Importa `reconcileList` del opcional `jods/list`. Las apps que no lo usan pagan **0 B** en `jods`, `jods/element`, `jods/h` y `jods/html`. Tamaño: [Cuándo usar cuál](#when-to-use-which).

`reconcileList(parent, items, keyOf, render)`:

- `parent` debe contener solo filas de lista (`ul`, `ol`, `tbody`, o un wrapper dedicado).
- `keyOf(item, index)` debe devolver un primitivo estable (`id`).
- `render(item, index, node)` recibe el nodo anterior de esa clave (`undefined` en la primera creación). Actualiza ese nodo in situ y devuelve un nodo `Element` o `Text`. No devuelvas un `DocumentFragment` (se vacía en el siguiente paso) ni un `HtmlResult` (lanza un `TypeError`).
- Las claves ausentes (`null` / `undefined`) o duplicadas omiten ese ítem. Los nodos de fila no usados se eliminan.

Pon el texto de usuario en `textContent` o en el `.value` del input. Escribe un campo solo cuando haya cambiado.

#### TodoList con `jods/html` (recomendado)

Mantén un `<ul>` estable. Reconcilia filas dentro de él y luego inserta ese nodo en la plantilla. `reconcileList` necesita un `Element` DOM por fila, mientras que ``render(li, html`...`)`` te deja escribir y parchear el markup de la fila con `jods/html` in situ. Las escrituras directas al store (`item.done = !item.done`, `todos.items.push(...)`, `todos.items = next`) programan un pintado de `JodsElement`. Sin hooks.

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html, render } from "jods/html";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build() {
    this.ul = document.createElement("ul");
  }
  render() {
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        const li = node ?? document.createElement("li");
        render(
          li,
          html`
            <input
              type="checkbox"
              .checked=${item.done}
              @change=${() => {
                item.done = !item.done;
              }}
            />
            <input
              .value=${item.text}
              @input=${(e) => {
                item.text = e.target.value;
              }}
            />
            <button
              type="button"
              @click=${() => {
                const i = todos.items.indexOf(item);
                if (i > 0) {
                  const next = todos.items.slice();
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  todos.items = next;
                }
              }}
            >
              Up
            </button>
            <button
              type="button"
              @click=${() => {
                todos.items = todos.items.filter((row) => row.id !== item.id);
              }}
            >
              Delete
            </button>
          `
        );
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          batch(todos, () => {
            todos.items.push({
              id: todos.nextId++,
              text,
              done: false,
            });
            todos.draft = "";
          });
        }}
      >
        <input
          .value=${todos.draft}
          @input=${(e) => {
            todos.draft = e.target.value;
          }}
        />
        <button type="submit">Add</button>
      </form>
      ${this.ul}
    `;
  }
}
TodoList.define("x-todo-list");
```

Este ejemplo no usa `key`, así que el nodo estable `this.ul` es lo que conserva la identidad de las filas. Con `key=${item.id}` en cada `<li>`, `html` lo hace por ti y puedes quitar `this.ul` y `jods/list`.

:::tip 🪶 Sustitución con bundle más pequeño
¿Necesitas la misma lista con `jods/h`? Abre los detalles de abajo, o mira el snippet corto de lista con `jods/h` en [Referencia](#reference-jodsh-list).
:::

<details>
<summary>La misma lista con <code>jods/h</code></summary>

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build(root) {
    this.input = h("input", {
      oninput: () => {
        todos.draft = this.input.value;
      },
    });
    this.ul = h("ul");
    root.append(
      h(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const text = todos.draft.trim();
            if (!text) return;
            batch(todos, () => {
              todos.items.push({
                id: todos.nextId++,
                text,
                done: false,
              });
              todos.draft = "";
            });
          },
        },
        this.input,
        h("button", { type: "submit" }, "Add")
      ),
      this.ul
    );
  }
  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        let li = node;
        if (!li) {
          li = h(
            "li",
            { "data-id": String(item.id) },
            h("input", { type: "checkbox", "data-toggle": "" }),
            h("input", { "data-edit": "" }),
            h("button", { type: "button", "data-up": "" }, "Up"),
            h("button", { type: "button", "data-del": "" }, "Delete")
          );
          li.querySelector("[data-toggle]").onchange = () => {
            item.done = !item.done;
          };
          li.querySelector("[data-edit]").oninput = (e) => {
            item.text = e.target.value;
          };
          li.querySelector("[data-up]").onclick = () => {
            const i = todos.items.indexOf(item);
            if (i > 0) {
              const next = todos.items.slice();
              [next[i - 1], next[i]] = [next[i], next[i - 1]];
              todos.items = next;
            }
          };
          li.querySelector("[data-del]").onclick = () => {
            todos.items = todos.items.filter((row) => row.id !== item.id);
          };
        }
        const box = li.querySelector("[data-toggle]");
        const edit = li.querySelector("[data-edit]");
        box.checked = item.done;
        if (edit.value !== item.text) edit.value = item.text;
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
  }
}
TodoList.define("x-todo-list");
```

</details>

<details>
<summary>La misma lista con <code>jods/element</code> plano</summary>

```js
reconcileList(this.ul, todos.items, (item) => item.id, (item, _index, node) => {
  const li = node ?? document.createElement("li");
  li.dataset.id = String(item.id);
  if (li.textContent !== item.text) li.textContent = item.text;
  li.classList.toggle("done", item.done);
  return li;
});
```

</details>

### Cuándo usar cuál {#when-to-use-which}

Tamaños gzip de [Tamaño del bundle](https://jods.run/es/bundle-size.md). Las entradas opcionales no usadas se quedan en **0 B**.

| Opción | Gzip | Úsalo cuando |
| --- | --- | --- |
| `jods/html` | **4.82 kB** con `jods/element`, **3.04 kB** standalone | Valor predeterminado recomendado - HTML familiar al estilo Lit |
| `jods/h` | **2.23 kB** con `jods/element`, **401 B** standalone | Sustitución más pequeña para bundles mínimos / agentes de código |
| `jods/element` plano | **1.99 kB** | Enlaces DOM manuales, sin ayudante de markup |
| `jods/list` | **+554 B** | Filas con clave que conservan foco e identidad DOM |
| Shadow DOM / `static props` | (en `jods/element`) | Encapsulación y props de padre a hijo |
| `HTMLElement` plano | **0 B** | Cero dependencia de `jods/element` |
| Ya estás en Lit | **0 B** extra | Llama a `store.subscribe(() => this.requestUpdate())` y omite `JodsElement` |

**Mezclar ayudantes por rol.** Por defecto usa `jods/html` para la UI de la app. Baja a `jods/h` en rutas retenidas o calientes, o cuando el presupuesto gzip aprieta. Puedes mezclar ambos en una app; los ayudantes no usados se quedan fuera del bundle.

## Estilos y shadow {#styling}

`jods/element` se queda sin runtime de estilos (**0 B**). Elige una ruta según el escenario.

### Apps (recomendación por defecto)

Quédate en **Light DOM** (el valor por defecto). Importa archivos `.css` estándar (propiedades personalizadas CSS, `[data-theme]`, `@scope` nativo, CSS Modules) o usa Tailwind CSS. Solo en build: **0 B** de runtime JS de estilos.

Vite extrae, minifica y hashea automáticamente un `.css` separado y cacheable. Hojas globales, temas, tipografías web y utilidades de Tailwind funcionan de entrada, sin fricción de Shadow DOM.

Nota de Tailwind CSS v4: las reglas `@property` solo se registran a alcance de documento (no dentro de Shadow DOM), así que las clases de utilidad que dependen de ellas funcionan limpiamente en Light DOM sin workarounds extra. Además, `CSSStyleSheet.replaceSync()` descarta las reglas `@import`, así que mantén los imports en una hoja de estilos normal (o Light DOM) en lugar de alimentar CSS importado a través de `replaceSync`.

```js
// main.js (app entry)
import "./styles.css";
import "./components/x-counter.js";
```

```css
/* styles.css */
:root,
[data-theme="light"] {
  --ink: #1a1a1a;
  --surface: #f7f7f5;
}

[data-theme="dark"] {
  --ink: #f5f5f5;
  --surface: #121212;
}

@scope (x-counter) {
  :scope {
    color: var(--ink);
    background: var(--surface);
  }
}
```

```js
// x-counter.js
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

### Widgets con Shadow DOM {#3-jodselement--shadow}

Usa **Shadow DOM** (`static shadow = true`) cuando necesites encapsulación sin choques para widgets embebibles o portables. Los estilos con alcance se quedan dentro. Prefiere archivos `.css` reales sobre cadenas `<style>` inline.

`true` significa `{ mode: "open" }`. Pasa un `ShadowRootInit` completo para modo closed. Se reutiliza un `shadowRoot` existente (shadow DOM declarativo).

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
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

#### Vite `?inline` + `adoptedStyleSheets`

Importa un archivo `.css` real con `?inline`, crea un `CSSStyleSheet` a nivel de módulo y adóptalo una vez en `build(root)` (o `onconnect()`). Así conservas el tooling de editor y la minificación CSS sobre `.css` reales, y la hoja se parsea una vez por módulo para todas las instancias vía `adoptedStyleSheets`. Vite sigue empaquetando la cadena minificada en el chunk JS, así que para un `.css` separado y cacheable de forma independiente usa `?url` + `<link rel="stylesheet">` en su lugar.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import styles from "./widget.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XWidget extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
  }
  render() {
    return html`<p part="label">Hello</p>`;
  }
}
XWidget.define("x-widget");
```

```css
/* widget.css */
:host {
  display: block;
  color: var(--widget-ink, #1a1a1a);
}

p {
  margin: 0;
  font: 600 1rem system-ui;
}
```

#### Vite `?url` + `<link rel="stylesheet">`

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

### Qué se encapsula {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| El CSS de la página entra | sí | no (salvo `::part` / `::slotted`) |
| Tus estilos se filtran hacia fuera | sí | no |
| `document.querySelector` encuentra hijos | sí | no |
| Hijos existentes / slots | fácil | usa `<slot>` |
| Retargeting de `target` en eventos | no | sí. Escucha en nodos dentro de `root`, no en el host |

`JodsElement` encapsula solo el **ciclo de vida**, no el estado ni los estilos. Un `const counter = store(...)` a nivel de módulo lo comparten todas las instancias. Para estado por instancia:

```js
class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render() {
    this.root.textContent = String(this.state.count);
  }
}
```

### Qué evitar (y por qué)

- **Cadenas de plantilla inline en `CSSStyleSheet.replaceSync` dentro de archivos JS/TS.** Cualquier edición de JS invalida el cacheo de CSS porque los estilos viven en el chunk JS. También te saltas la minificación CSS estándar y el tooling de editor/lint, y la sintaxis es incómoda de mantener. Prefiere un archivo `.css` real y cacheable por separado vía Vite `?url` + `<link rel="stylesheet">` (Shadow DOM) o un import CSS estándar en Light DOM.
- **Runtimes de estilos CSS-in-JS.** Fuera del alcance de jods. `jods/element` se queda delgado y orientado a estándares con **0 B** de runtime de estilos.

## Referencia {#reference}

Detalles de ciclo de vida, notas multi-store, recetas y salidas de emergencia.

### Ciclo de vida

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

### Varios stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

`render()` hace auto-seguimiento de cada store de jods que lee. Cada store rastrea dependencias
finas de ese pintado (y de renders posteriores), así que las claves no leídas no
vuelven a pintar. Un cambio en una clave leída de cualquiera de los stores programa un re-render.

Las declaraciones explícitas `store` / `stores` siguen admitidas:

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  stores = [counter, todos];
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

Usa declaraciones explícitas para stores personalizados con `subscribe()`, o cuando un store deba
volver a pintar aunque un `render()` concreto no lo lea.

:::note ⚠️ Caveats del auto-seguimiento

- Llamar a `json(store)` o `getState()` dentro de `render()` no auto-suscribe en stores no declarados. Declara `store` o `stores` cuando necesites suscripción al store completo.
- Si `render()` lanza antes de cualquier lectura de store, el elemento aún no se ha suscrito y no se recuperará automáticamente con escrituras posteriores al store hasta que llames a `update()` o cambie un atributo observado.
- Un read-modify-write dentro de `render()` (como `telemetry.renders += 1`) lee la clave y suscribe el elemento a su propia escritura, así que mantén las escrituras en manejadores de eventos o contadores locales.
- `update()` y los atributos observados durante el pintado de connect no programan otro pintado. Una escritura a un store de jods durante el primer pintado de connect tampoco vuelve a pintar (la pantalla puede quedarse detrás de ese store). Prefiere escribir desde manejadores de eventos. Un store personalizado que notifica durante `subscribe()` y se escribe durante el primer pintado de connect hace un follow-up para que la pantalla coincida. Una reconexión o un pintado posterior que escribe un store que lee hace un follow-up una vez. El tope de spin de 8 sigue deteniendo un `render()` posterior que sigue llamando a `update()`.

:::

### Fila de lista idiomática con `jods/h` {#reference-jodsh-list}

Forma corta y escaneable de `jods/h` + `reconcileList` (el TodoList completo vive bajo [Listas e inputs](#lists-and-inputs)):

```js
reconcileList(
  this.ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li =
      node ??
      h(
        "li",
        null,
        h("input", {
          type: "checkbox",
          onchange: () => {
            item.done = !item.done;
          },
        }),
        h("span")
      );
    li.querySelector("span").textContent = item.text;
    li.querySelector("input").checked = item.done;
    return li;
  }
);
```

### Recetas

Estas se quedan en tu componente, no en `jods/element`.

#### Programación con `requestAnimationFrame`

El batching por microtarea es el valor por defecto. Prefiere rAF cuando quieras alinearte con el pintado (p. ej. UI ligada al scroll).
`update()` es el punto de override admitido; los campos de abajo son detalles de implementación de `JodsElement`
y pueden cambiar. Prefiere copiar esta receta con cuidado, o abre un issue si necesitas un hook público de scheduler.
Un `update()` sobrescrito debe llamar a `this._paint()` (no a `this.render()`) para que las lecturas condicionales en `render()` se vuelvan a rastrear:

```js
// in a subclass: replace update's microtask with rAF
update() {
  if (this._queued || !this._subs) return;
  this._queued = true;
  requestAnimationFrame(() => {
    if (!this._queued) return;
    this._queued = false;
    if (this._subs) this._paint();
  });
}
```

#### Limpieza con `AbortSignal`

`this.signal` es un `AbortSignal` acotado a la conexión. `JodsElement` crea el controller de forma perezosa en la primera lectura mientras el elemento está conectado, lo aborta al desconectar, justo después de `ondisconnect()` y devuelve una señal nueva al reconectar. Pásalo a `addEventListener`, `fetch`, `scheduler.postTask` o `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Lee `this.signal` en `onconnect()` o en un manejador de eventos. Una lectura antes de conectar, dentro de `build()` o después de desconectar devuelve una señal ya abortada y registra un aviso de desarrollo (se elimina en builds de producción). Una clave `signal` en `static props` lo reemplaza, pero TypeScript ya no permite que una subclase declare un miembro con ese nombre. Asignar `this.signal = ...` lanza un error, porque es de solo lectura. Mantén cada clase `JodsElement` en su propio archivo.

#### `adoptedStyleSheets`

Prefiere un archivo `.css` real (Vite `?inline`) sobre cadenas de plantilla inline. Guía completa: [Estilos](#styling).

```js
// x-counter.js
import { JodsElement } from "jods/element";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    // ...
  }
}
XCounter.define("x-counter");
```

#### `ElementInternals` (asociado a formularios)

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

#### Props vía getters / setters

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

#### Shadow DOM declarativo (DSD)

Si el host ya tiene un `shadowRoot` (de SSR / `<template shadowrootmode="open">`), `JodsElement` lo reutiliza y no llama a `attachShadow` de nuevo. Pon el markup en esa plantilla. `build(root)` sigue corriendo una vez para cablear listeners y cachear nodos.

Establece `static shadow = true` cuando pretendas renderizar en ese shadow root. En desarrollo (`process.env.NODE_ENV !== "production"`), si `connectedCallback` encuentra un `shadowRoot` abierto y `static shadow` no está definido, `jods/element` advierte que `render()` apunta al Light DOM mientras el Shadow DOM declarativo lo oculta. Las builds de producción eliminan la advertencia (**0 B**).

#### Hidratación static-first {#static-hydrate}

Actívala con `static hydrate = true` (por defecto `false`) para que el navegador muestre el Light DOM o el Shadow DOM declarativo abierto existente antes de que `jods/element` confirme el `html`. Independiente del entorno y del renderizador: la misma bandera funciona con HTML estático o con cualquier servidor, SSG o edge.

En la primera conexión, cuando el root de renderizado ya tiene un `firstElementChild` antes de que corra `build()`, aún no se ha confirmado ninguna plantilla `html` y la conexión no está sucia, `render()` sigue ejecutándose para que el auto-seguimiento registre lecturas del store, pero el resultado `html` no se confirma. Los shells vacíos solo con espacios en blanco siguen renderizando de inmediato, incluso si `build()` añade un hijo. Los atributos del parser y de `innerHTML` no ensucian la hidratación. Las escrituras de props antes de conectar, `setAttribute()` programático, actualizaciones de atributo, prop o store en `onconnect()`, y cualquier reconexión confirman DOM fresco. Un `onconnect()` solo de listeners mantiene el árbol estático. El siguiente pintado (mutación del `store`, cambio de prop o atributo, o `this.update()`) confirma el `html` una vez; luego las actualizaciones parchean in situ. Sin `static hydrate = true`, la conexión sigue reemplazando el markup estático de inmediato.

Light DOM:

```html
<counter-el><b>0</b></counter-el>
```

```js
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

- Los listeners delegados en el host siguen funcionando tras el primer commit. Los listeners unidos directamente a nodos hijos estáticos se pierden cuando ese primer commit reemplaza esos nodos.
- Los valores tecleados en campos de formulario antes del upgrade no se copian al primer commit de `html`. Lee el estado vivo del input en `render()`, o retrasa el primer commit hasta después de capturar esos valores.
- La hidratación omite el primer commit solo en la conexión inicial. Una reconexión siempre confirma el estado actual.
- Un `onconnect()` solo de listeners mantiene el DOM SSR estático. Escrituras al store, a props o `setAttribute()` dentro de `onconnect()` confirman DOM fresco.

### Interop con Lit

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

### Sigue siendo tu trabajo

- Lee el store **vivo** en `render()` (`counter.count`), no los args de snapshot de `subscribe`. Leer un snapshot (o no leer ninguna clave) no rastrea nada, así que vuelves a renderizar en cada cambio hasta que un pintado registre deps finas.
- Las dependencias se **vuelven a rastrear en cada notificación** (y en cada pintado de `JodsElement`). Las claves que empiezas a leer tras un cambio de condición se rastrean en esa pasada, y las claves que dejas de leer ya no notifican a ese suscriptor.
- Parchea nodos en `render()`, devuelve `html\`...\``, o devuelve un `Node` / `Node[]` de `h(...)`. No reasignes `innerHTML` (pierdes foco / estado de input). Prefiere actualizaciones de lista con clave a vaciar hijos. Devolver `undefined` conserva un pintado imperativo. Devolver `null` / `false` vacía `this.root`. Devolver `Node` / `Node[]` reemplaza los nodos de estilo de `build(root)`; usa `adoptedStyleSheets` o devuelve el nodo de estilo en el array.
- Pon el texto de usuario en `textContent`, nunca como HTML.
- En shadow DOM, escucha en nodos dentro de `root`, no en el host (`event.target` se retargetea).
- Llama a `this.update()` desde setters de propiedades personalizadas. Los setters de `static props` y los atributos observados ya lo hacen.

Un `render()` que lanza se captura y se registra con `console.error`. Corrige el bug. Si lanzó antes de cualquier lectura de store, llama a `update()` (o cambia un atributo observado) para que el elemento pueda suscribirse y pintar de nuevo. Los casos límite de timing del pintado de connect viven bajo [Caveats del auto-seguimiento](#several-stores).

### `HTMLElement` plano {#1-plain-htmlelement}

Receta mínima (~15 líneas). Tú controlas el guard de build y el batching. **0 B** de `jods/element`.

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

## Prueba un componente {#testing}

Las pruebas pueden ejecutarse en Node, sin navegador. Sirven `linkedom` y `jsdom`. Define tres globales antes de importar el componente:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.textContent.trim(), "1");
});
```

Usa un navegador real para el foco, el diseño y las animaciones. `linkedom` no los tiene.

## Ver también

- [Estilos](#styling): apps en Light DOM, widgets en Shadow DOM, Vite `?inline` / `?url`
- [Integraciones de frameworks](https://jods.run/es/guides/framework-integrations.md): React, Preact, Remix
- [Reactividad de grano fino](https://jods.run/es/fine-grained-reactivity.md): qué rastrea `subscribe`
- [Actualizaciones en lote](https://jods.run/es/batch.md): `batch(store, fn)` de `jods/batch`
- [Comparación](https://jods.run/es/comparison.md)
