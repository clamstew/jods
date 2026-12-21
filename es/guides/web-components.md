# Usar jods con Web Components

> Elementos personalizados simples con un store de jods. Sin ayudante, con JodsElement o con shadow

Un store de jods es un objeto plano que mutas (`counter.count++`). Un elemento personalizado es una clase simple. Conéctalos con `subscribe`. Sin hooks ni compilador.

Mantén las clases `JodsElement` en sus propios archivos. Empieza por el HTML familiar, etiquetado por el tamaño gzip medido:

1. `jods/html` (**4.40 kB** gzip con `jods/element`, **2.93 kB** standalone, **0 B** si no se usa) - recomendado / plantillas etiquetadas al estilo Lit
2. `jods/h` (**1.91 kB** gzip con `jods/element`, **401 B** standalone) - sustitución más pequeña para bundles mínimos y agentes de código
3. `jods/element` plano (**1.71 kB** gzip) - enlaces DOM manuales, sin ayudante de markup

Shadow DOM, `static props` y `jods/list` (**+522 B**) cubren encapsulación, props de padre a hijo y filas con clave. Para estilos, consulta [Estilos](#styling). El `HTMLElement` plano (**0 B**) queda al final de esta guía.

Lo que `JodsElement` hace por ti en cada ruta:

- **construcción única**: `build(root)` solo en la primera conexión (los movimientos / reconexiones la omiten)
- **auto-seguimiento**: `render()` registra las lecturas de stores de jods y vuelve a pintar cuando esos stores cambian. No hace falta declarar `store` / `stores`.
- **suscripción / cancelación**: cableada en `connectedCallback` / `disconnectedCallback`. Las declaraciones explícitas `store` / `stores` siguen admitidas para stores personalizados y para stores que deben volver a pintar aunque un renderizado concreto no los lea.
- **agrupamiento**: las notificaciones del store pasan por `update()`, y varias escrituras síncronas o atributos observados se fusionan en un renderizado de microtarea.

Usa `onconnect` / `ondisconnect` para recursos externos (listeners de window, temporizadores), no para configurar el DOM.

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

## 1. `jods/html` (**4.40 kB** con `jods/element`, **2.93 kB** standalone, **0 B** si no se usa) {#jodshtml-tagged-templates-293-kb-gzip}

Valor predeterminado recomendado para humanos. Plantillas etiquetadas al estilo Lit. `jods/html` solo mide **2.93 kB** gzip. Con `jods/element` el par es **4.40 kB**. Las apps que no lo usan pagan **0 B**. Mantén las clases `JodsElement` en sus propios archivos.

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

Aun así puedes llamar a `render(container, result)` tú mismo. En la primera llamada, monta. Cuando se reutiliza el **mismo `TemplateStringsArray` del punto de llamada**, solo actualiza in situ las zonas de inserción que cambiaron. Los nodos del DOM, el foco, la selección y el estado de `<input>` se quedan.

Mantén la plantilla en un solo punto de llamada para que los pintados posteriores actualicen in situ.

Zonas de inserción:

| Sintaxis | Función |
| --- | --- |
| `` html`<p>${v}</p>` `` | Texto / hijo. Cadenas, números, `Node`, resultados `html` anidados, arrays anidados. Omite `null` / `undefined` / `false` / `true`. |
| `` attr=${v} `` / `` attr="${v}" `` | Atributo de valor completo. `null` / `undefined` / `false` lo quitan; `true` asigna `""`. |
| `` class="card ${active ? "on" : ""}" `` | Atributo parcial / con varios huecos. Segmentos estáticos + valores convertidos a string; `null` / `undefined` / `false` se convierten en `""`. También `style="width:${w}%"` y `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Atributo booleano. Un valor truthy asigna `""`; un valor falsy lo quita. |
| `` .value=${v} `` / `` .checked=${v} `` | Propiedad del DOM, aplicada después de los hijos (`<select .value=${v}>`). Revierte ediciones de usuario rechazadas al volver a renderizar, conservando el foco. Las formas de atributo (`value=${v}`) dejan intactas las ediciones del usuario. |
| `` @click=${fn} `` | Listener de evento. Se sustituye cuando cambia la identidad de la función; se quita con `null` / `undefined` / `false`; no hace nada cuando se vuelve a pasar la misma referencia. |

Los arrays hijos en `html` siguen reconciliándose **por posición**. Para filas con clave, conserva un nodo contenedor estable y llama a `reconcileList` de `jods/list` (consulta [Listas e inputs](#lists-and-inputs)).

### Advertencias de `jods/html` {#jodshtml-caveats}

- **Identidad del punto de llamada.** El análisis se guarda en caché sobre el objeto `TemplateStringsArray`. Mantén la plantilla en un solo punto de llamada (una función o un método). Dos plantillas que se ven idénticas en sitios distintos son plantillas distintas y se vuelven a montar.
- **Listas posicionales.** Los arrays hijos mueven el contenido por índice. Usa `jods/list` cuando las filas deban conservar identidad al reordenar.
- **Elementos de texto en bruto.** Los huecos dentro de `<textarea>`, `<style>`, `<title>` y `<script>` no son fiables. Esos elementos tratan el markup como texto. Asigna `.value` / `textContent` en su lugar.
- **Contenido de `<template>`.** Los huecos dentro de un elemento `<template>` anidado no se recorren.
- **Marcadores de comentario.** Los huecos de hijo dejan marcadores de comentario con nonce en el DOM vivo (`innerHTML` los mostrará). Los marcadores internos de comentario y de atributo usan un nonce por carga para que comentarios estáticos como `<!--j#0-->` no colisionen.
- **Solo navegador.** `render` necesita `document`.
- **Trusted Types.** El montaje asigna `innerHTML` en un `<template>`. Una CSP de Trusted Types debe permitir esa asignación (o una política que pueda producir el markup).
- **Contenedores vaciados.** Si algo más llama a `container.replaceChildren()` o asigna `innerHTML = ""`, el siguiente `render` con la misma plantilla vuelve a montar en lugar de actualizar nodos desconectados.

## 2. `jods/h` (**1.91 kB** con `jods/element`, **401 B** standalone) {#jodsh-hyperscript-401-b-gzip}

Sustitución más pequeña cuando tú o un agente de código queréis el bundle más pequeño posible. Importa `JodsElement` desde `jods/element` (**1.71 kB**) y `h` desde `jods/h` (**401 B**). Juntos miden **1.91 kB** gzip. Mantén las clases `JodsElement` en sus propios archivos.

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      this.b,
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }
  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
```

`h(tag, props?, ...children)`:

- Pasa `null` como `props` cuando solo tienes hijos: `h("div", null, "hi")`.
- Las claves `on*` con un valor función llaman a `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Usa nombres de evento en minúsculas (`onclick`, no `onClick`).
- Las claves que empiezan por `"."` asignan una propiedad del DOM **después** de añadir los hijos, así que `h("select", { ".value": "b" }, optionA, optionB)` funciona.
- El resto de claves son atributos HTML: `null` / `undefined` / `false` quitan el atributo; `true` asigna `""`; en otro caso `String(value)`. `style` es un atributo string (`style: "color:red"`), no un objeto de estilos.
- Hijos: `null` / `undefined` / `false` / `true` se omiten (así `cond && h(...)` no renderiza nada). Los arrays se aplanan a cualquier profundidad. Los `Node` se añaden tal cual. Otros primitivos se convierten en nodos de texto.

`jods/h` crea **solo elementos HTML**. Para SVG, usa `jods/html` o `document.createElementNS`. No pases cadenas no confiables a `onclick` ni a `.innerHTML`. Pon el texto de usuario en hijos / `textContent`.

## 3. `jods/element` plano (**1.71 kB** gzip) {#2-jodselement}

El mismo contador con DOM en bruto y sin ayudante de markup. `build(root)` se ejecuta **una vez** por instancia; los listeners viven en los botones; cachea el `<b>`.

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

Prefiere `XCounter.define("x-counter")` después del cuerpo de la clase. Ese es el patrón por defecto: cero riesgo de orden, porque `static props` y `static shadow` terminan de inicializarse antes del registro.

`define("x-counter", XCounter)` también funciona. Si quieres registrar dentro del cuerpo de la clase, coloca `static { this.define("x-counter"); }` **debajo** de `static props` y `static shadow`. Invertir ese orden rompe las props reactivas (y puede omitir el shadow en nodos DOM que ya estén en el documento). En desarrollo (`process.env.NODE_ENV !== "production"`), `jods/element` registra una advertencia; en producción permanece en **0 B**. `MyEl.define(tag)` y `static { this.define(tag); }` devuelven el constructor de la subclase y no hacen nada si la etiqueta ya está registrada.

## Shadow DOM, `static props` y `jods/list` (**+522 B**)

Añade esto cuando necesites encapsulación, props de padre a hijo o filas con clave que conserven la identidad del DOM y el foco. `jods/list` suma **+522 B** gzip. Las apps que no lo usan pagan **0 B**.

### `JodsElement` + shadow {#3-jodselement--shadow}

Solo cambia una línea: `static shadow = true`. Los estilos con alcance se quedan dentro. Prefiere archivos `.css` reales frente a cadenas `<style>` en línea; consulta [Estilos](#styling) para los patrones recomendados de Shadow DOM.

```js
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.innerHTML = `<style>b{font:600 1.2rem system-ui}</style>`;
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

`true` significa `{ mode: "open" }`. Pasa un `ShadowRootInit` completo para el modo cerrado. Un `shadowRoot` existente (shadow DOM declarativo) se reutiliza.

### `static props` {#4-static-props}

Declara props por instancia con un objeto plano de valores predeterminados. Los tipos salen de `typeof` sobre cada valor predeterminado. Las claves primitivas se convierten en propiedades reactivas de la instancia y en atributos observados en kebab-case. Las claves de objeto, `null`, `undefined` y función se quedan solo en JS. Úsalo para pasar props de padre a hijo.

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

Pasa props después de crear o consultar el elemento. La asignación directa también funciona con objetos, arrays y funciones:

```js
const badge = document.createElement("x-badge") as XBadge;
// o: const badge = document.querySelector<XBadge>("x-badge");
badge.label = "Orders";
badge.maxItems = 20;
badge.user = { name: "Pip Hazel" };
badge.onSelect = (id) => console.log(id);
```

Cómo pasar props:

1. **Atributos HTML declarativos** (solo cadenas y primitivos): `<x-badge label="Orders" max-items="20"></x-badge>`
2. **Enlace de padre a hijo** en `jods/html` (``.prop=${value}``) y `jods/h` (`h("x-badge", { label, maxItems, ".user": user })`)
3. **Asignación directa de propiedades JS** tras `createElement` / `querySelector` (también sirve para objetos, arrays y funciones)

En TypeScript, añade campos `declare` coincidentes en la subclase (`declare label: string`). Las propiedades directas coinciden con los elementos nativos, así que `jods/html` puede enlazar `` .user=${user} `` y `jods/h` puede pasar `{ label, maxItems, ".user": user }`.

Reglas:

- `string`: atributo observado. Si falta el atributo, se conserva el valor predeterminado.
- `number`: atributo observado. `null`, `""` y `NaN` vuelven al valor predeterminado. `"0"`, `"-5"` y `"3.14"` se convierten con `Number`.
- `boolean`: presencia HTML. Presente significa `true`, incluido `disabled="false"`. Ausente significa `false`.
- Asignar `el.maxItems = 20` o `el.user = next` omite los no-ops de `Object.is` y llama a `update()`.
- Los atributos no se reflejan por defecto. Las escrituras en JS se quedan fuera del DOM.
- Las propiedades propias previas a la mejora (`el.items = [...]` antes de `customElements.define()`) se recuperan al conectar.
- Una propiedad JS asignada antes de conectar gana sobre el valor predeterminado.
- Los atributos HTML iniciales se leen antes del primer pintado. La conexión sigue pintando una vez.

Advertencia del `boolean` predeterminado `true`: quitar el atributo produce `false`, aunque el valor predeterminado fuera `true`. Ese es el comportamiento estándar de presencia HTML.

Los valores predeterminados de array y objeto se comparten por referencia entre instancias. `static props` es una bolsa superficial de primitivos. Sustituye arrays y objetos. Una mutación in situ como `.push()` no llama a `update()`.

En desarrollo, los valores predeterminados de objeto plano y array en `static props` se congelan en profundidad, y `jods/element` avisa una vez por cada valor mutable. Los objetos y arrays anidados también se congelan. Los proxies de `store()`, las devoluciones de llamada y las instancias de clase (`Date`, `Map`, `Set`, nodos DOM, clases personalizadas) se dejan intactos. Node y los bundlers cargan `dist/element.dev.js` mediante la condición de exportación `development`. El `jods/element` de producción se mantiene recortado (**0 B**).

```js
// Evitar: muta el valor predeterminado compartido y omite update()
this.items.push(x);

// Preferir: el reemplazo inmutable dispara update()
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

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render() {
    this.root.textContent = this.items.join(",");
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError en desarrollo (valor predeterminado compartido congelado)
a.items = [...a.items, "x"]; // reemplazo reactivo
```

Una subclase sin su propio `static props` hereda el objeto padre. Una subclase que declara `static props` lo sustituye. Extiende con spread del objeto padre: `static props = { ...Parent.props, extra: "" }`. Si la subclase ya define un getter o setter para una clave, `JodsElement` deja ese accessor intacto.

Evita nombres integrados de `HTMLElement` como `id`, `title` y `hidden`.

### Listas e inputs {#lists-and-inputs}

Las listas con clave reutilizan nodos de fila por id, de modo que un `<input>` dentro de una fila conserva el foco al reordenar, insertar y borrar. Importa `reconcileList` desde el `jods/list` opcional (**522 B** gzip). Las apps que no lo usan pagan **0 B** en `jods`, `jods/element`, `jods/h` y `jods/html`.

`reconcileList(parent, items, keyOf, render)`:

- `parent` debe contener solo filas de lista (`ul`, `ol`, `tbody` o un envoltorio dedicado).
- `keyOf(item, index)` debe devolver un primitivo estable (`id`).
- `render(item, index, node)` recibe el nodo anterior de esa clave (`undefined` en la primera creación). Actualiza ese nodo in situ y devuelve un nodo `Element` o `Text`. No devuelvas un `DocumentFragment` (se vacía en la siguiente pasada) ni un `HtmlResult` (eso lanza un `TypeError`).
- Las claves ausentes (`null` / `undefined`) o duplicadas omiten ese elemento. Los nodos de fila no usados se eliminan.

Pon el texto de usuario en `textContent` o en el `.value` del input. Escribe un campo solo cuando haya cambiado.

### TodoList con `jods/html` (recomendado)

Conserva un nodo `<ul>` estable. Reconcilia las filas en él y luego coloca ese nodo en la plantilla. `reconcileList` necesita un `Element` del DOM por fila, mientras que ``render(li, html`...`)`` te permite escribir y parchear el markup de la fila con `jods/html` in situ. Las escrituras directas al store (`item.done = !item.done`, `todos.items.push(...)`, `todos.items = next`) programan un solo pintado de `JodsElement`. Sin hooks.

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
                  const swap = next[i - 1];
                  next[i - 1] = next[i];
                  next[i] = swap;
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

Los arrays hijos de `html` siguen siendo posicionales. El nodo estable `this.ul` es lo que conserva la identidad de las filas.

:::tip 🪶 Sustitución por un bundle más pequeño
La misma lista con `jods/h` (**401 B** standalone / **1.91 kB** con `jods/element`) es un reemplazo directo cuando tú o un agente de código queréis un bundle más pequeño. Ver abajo.
:::

### La misma lista con `jods/h`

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
        const li =
          node ??
          h(
            "li",
            { "data-id": String(item.id) },
            h("input", { type: "checkbox", "data-toggle": "" }),
            h("input", { "data-edit": "" }),
            h("button", { type: "button", "data-up": "" }, "Up"),
            h("button", { type: "button", "data-del": "" }, "Delete")
          );
        const box = li.querySelector("[data-toggle]");
        const edit = li.querySelector("[data-edit]");
        box.checked = item.done;
        if (edit.value !== item.text) edit.value = item.text;
        li.classList.toggle("done", item.done);
        return li;
      }
    );
  }
}
TodoList.define("x-todo-list");
```

### La misma lista con `jods/element` plano

```js
reconcileList(this.ul, todos.items, (item) => item.id, (item, _index, node) => {
  const li = node ?? document.createElement("li");
  li.dataset.id = String(item.id);
  if (li.textContent !== item.text) li.textContent = item.text;
  li.classList.toggle("done", item.done);
  return li;
});
```

## Cuándo usar cada uno

| Opción | Úsalo cuando |
| --- | --- |
| `jods/html` (**4.40 kB** con `jods/element`, **2.93 kB** standalone) | Valor predeterminado recomendado - HTML familiar al estilo Lit |
| `jods/h` (**1.91 kB** con `jods/element`, **401 B** standalone) | Sustitución más pequeña para bundles mínimos / agentes de código |
| `jods/element` plano (**1.71 kB**) | Enlaces DOM manuales, sin ayudante de markup |
| Shadow DOM / `static props` / `jods/list` (**+522 B**) | Encapsulación, props de padre a hijo, filas con clave |
| `HTMLElement` plano (**0 B**) | Cero dependencia de `jods/element` |
| Ya usas Lit | Llama a `store.subscribe(() => this.requestUpdate())` y omite `JodsElement` |

## Qué se encapsula {#what-gets-encapsulated}

| | DOM ligero | Shadow DOM |
| --- | --- | --- |
| El CSS de la página entra | sí | no (salvo `::part` / `::slotted`) |
| Tus estilos salen | sí | no |
| `document.querySelector` encuentra hijos | sí | no |
| Hijos / slots existentes | fácil | usa `<slot>` |
| Reasignación de `target` del evento | no | sí. Escucha en nodos dentro de `root`, no en el host |

`JodsElement` encapsula solo el **ciclo de vida**, no el estado ni los estilos. Un `const counter = store(...)` a nivel de módulo lo comparten todas las instancias. Para estado por instancia:

```js
class XCounter extends JodsElement {
  state = store({ count: 0 }); // un store por elemento
  render() {
    this.root.textContent = String(this.state.count);
  }
}
```

## Estilos {#styling}

`jods/element` se mantiene sin runtime de estilos (**0 B**). Elige el camino según el escenario.

### Apps (recomendación predeterminada)

Quédate en el **DOM ligero** (el valor predeterminado). Importa archivos `.css` estándar (propiedades personalizadas CSS, `[data-theme]`, `@scope` nativo, CSS Modules) o usa Tailwind CSS. Solo en tiempo de build: **0 B** de runtime JS de estilos.

Vite extrae, minifica y hashea automáticamente un `.css` cacheable por separado. Las hojas de estilo globales, los temas, las web fonts y las utilidades de Tailwind funcionan de inmediato, sin fricción de Shadow DOM.

```js
// main.js (entrada de la app)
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

### Componentes encapsulados sin choques (widgets embebibles / portátiles)

Usa **Shadow DOM** (`static shadow = true`) con archivos `.css` reales, no cadenas de plantilla en línea. El CSS global de la página no atraviesa el límite del shadow, así que los estilos se quedan locales.

#### Vite `?inline` + `adoptedStyleSheets`

Importa un archivo `.css` real, crea un `CSSStyleSheet` a nivel de módulo y adóptalo una vez en `build(root)` (o `onconnect()`). Se conservan el tooling del editor y la minificación de CSS. La hoja se analiza una vez por módulo en todas las instancias. Vite sigue empaquetando la cadena minificada en el chunk de JS.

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

Importa la URL hasheada del asset y renderiza un `<link>` dentro del shadow root. La hoja de estilo permanece como un `.css` separado e independientemente cacheable.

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

Para tematización intencional a través del límite del shadow, usa propiedades personalizadas CSS (`--var` en el host o en un ancestro) y `::part()` para superficies internas seleccionadas. Consulta [Qué se encapsula](#what-gets-encapsulated).

### Qué evitar (y por qué)

- **Cadenas de plantilla en línea con `CSSStyleSheet.replaceSync` en archivos JS/TS.** Cualquier edición de JS invalida la caché de CSS porque los estilos viven en el chunk de JS. También te saltas la minificación estándar de CSS y el tooling de editor/lint, y la sintaxis es incómoda de mantener. Prefiere un archivo `.css` real con Vite `?inline` o `?url`.
- **Runtimes de estilos CSS-in-JS.** Fuera del alcance de jods. `jods/element` se mantiene delgado y orientado a estándares con **0 B** de runtime de estilos.

## Ciclo de vida

```
primera conexión:  build(root) → onconnect → subscribe → render (sync)
cambio de store:   schedule → render (una microtarea)
desconexión:       unsubscribe → ondisconnect
reconexión:        onconnect → subscribe → render (sync)   // build omitido
```

## Varios stores

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

`render()` hace auto-seguimiento de cada store de jods que lee. Cada store rastrea
dependencias de grano fino a partir de ese pintado (y de los renderizados posteriores),
así que las claves no leídas no vuelven a pintar. Un cambio en una clave leída de
cualquiera de los stores programa un solo re-renderizado.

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

:::note ⚠️ Advertencias del auto-seguimiento

- Leer una clave ausente en un store no declarado no suscribe. Añadir esa clave más tarde no vuelve a pintar el elemento hasta que llames a `update()` o cambie un atributo observado, a menos que declares el store con `store` / `stores`.
- Llamar a `json(store)` o `getState()` dentro de `render()` no hace auto-suscripción en stores no declarados. Declara `store` o `stores` cuando necesites una suscripción a todo el store.
- Si `render()` lanza antes de cualquier lectura de store, el elemento aún no se ha suscrito y no se recuperará solo con escrituras posteriores al store hasta que llames a `update()` o cambie un atributo observado.
- Un read-modify-write dentro de `render()` (como `telemetry.renders += 1`) lee la clave y suscribe el elemento a su propia escritura, así que deja las escrituras en manejadores de eventos o contadores locales.

:::

## Recetas

Esto se queda en tu componente, no en `jods/element`.

### Programación con `requestAnimationFrame`

El agrupamiento por microtarea es el predeterminado. Prefiere rAF cuando quieras alinear con el pintado (p. ej. UI ligada al scroll).
`update()` es el punto de anulación admitido; los campos de abajo son detalles de implementación de `JodsElement`
y pueden cambiar. Prefiere copiar esta receta con cuidado, o abre una issue si necesitas un hook público de scheduler.
Un `update()` anulado debe llamar a `this._paint()` (no a `this.render()`) para que las lecturas condicionales de `render()` se vuelvan a rastrear:

```js
// en una subclase: sustituir la microtarea de update por rAF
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

### Limpieza con `AbortSignal`

```js
onconnect() {
  this.ac = new AbortController();
  window.addEventListener("resize", () => this.update(), {
    signal: this.ac.signal,
  });
  fetch("/api", { signal: this.ac.signal });
}
ondisconnect() {
  this.ac.abort();
}
```

### `adoptedStyleSheets`

Prefiere un archivo `.css` real (Vite `?inline`) frente a cadenas de plantilla en línea. Guía completa: [Estilos](#styling).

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

### `ElementInternals` (asociado a formulario)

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

### Props mediante getters / setters

Prefiere `static props` para el caso habitual. Usa accessors manuales cuando necesites coerción personalizada o reflexión de atributos.

`attributeChangedCallback` ya llama a `update()`. Refleja los atributos con setters:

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

Si el host ya tiene un `shadowRoot` (desde SSR / `<template shadowrootmode="open">`), `JodsElement` lo reutiliza y no vuelve a llamar a `attachShadow`. Pon el markup en esa plantilla. `build(root)` sigue ejecutándose una vez para cablear listeners y guardar nodos en caché.

## Interoperabilidad con Lit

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

- Lee el store **en vivo** en `render()` (`counter.count`), no los argumentos de instantánea de `subscribe`. Leer una instantánea (o no leer ninguna clave) no rastrea nada, así que vuelves a renderizar en cada cambio hasta que un pintado registre dependencias de grano fino.
- Las dependencias se **vuelven a rastrear en cada notificación** (y en cada pintado de `JodsElement`). Las claves que empiezas a leer cuando una condición cambia más tarde se rastrean en esa ejecución, y las claves que dejas de leer ya no notifican a ese suscriptor.
- Parchea nodos en `render()`, o devuelve `html\`...\``. No reasignes `innerHTML` (pierde el foco / el estado de los inputs). Prefiere actualizaciones de lista con clave a vaciar los hijos.
- Pon el texto de usuario en `textContent`, nunca como HTML.
- En shadow DOM, escucha en nodos dentro de `root`, no en el host (`event.target` se reasigna).
- Llama a `this.update()` desde setters de propiedades personalizadas. Los setters de `static props` y los atributos observados ya lo hacen.
- Un `render()` que lanza se captura y se registra con `console.error`. Corrige el error. Si lanzó antes de cualquier lectura de store, llama a `update()` (o cambia un atributo observado) para que el elemento pueda suscribirse y pintar de nuevo.
- `update()` y los atributos observados durante el pintado de conexión no programan otro pintado.
- Una escritura al store de jods durante el primer pintado de conexión no vuelve a pintar. La pantalla puede quedarse atrás respecto a ese store.
- Un store personalizado que notifica durante `subscribe()` y se escribe durante el primer pintado de conexión sí se actualiza después. La pantalla coincide.
- Una reconexión o un pintado posterior que escribe un store que lee se actualiza una vez más.
- Prefiere escribir desde manejadores de eventos.
- El tope de 8 giros sigue deteniendo un `render()` posterior que sigue llamando a `update()`.

## `HTMLElement` plano (**0 B**) {#1-plain-htmlelement}

Receta mínima (~15 líneas). Tú te encargas de la guarda de construcción y del agrupamiento.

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

`subscribe()` llama de inmediato, así que el primer renderizado es síncrono. El agrupamiento (fusionar varias mutaciones en un solo renderizado) es algo que añadirías tú mismo con `queueMicrotask`.

## Véase también

- [Estilos](#styling): apps en DOM ligero, widgets con Shadow DOM, Vite `?inline` / `?url`
- [Integraciones con frameworks](https://jods.run/es/guides/framework-integrations.md): React, Preact, Remix
- [Reactividad de grano fino](https://jods.run/es/fine-grained-reactivity.md): qué rastrea `subscribe`
- [Actualizaciones agrupadas](https://jods.run/es/batch.md): `batch(store, fn)` de `jods/batch`
- [Comparación](https://jods.run/es/comparison.md)
