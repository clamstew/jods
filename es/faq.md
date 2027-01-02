# Preguntas y respuestas

> Respuestas cortas a lo que preguntan las personas y los agentes de código cuando crean con jods

# ❓ Preguntas y respuestas

Cada respuesta se entiende sola, así que puedes leer solo la que necesitas. ¿Falta algo? [Pregunta aquí](https://github.com/clamstew/jods/issues/426).

En los ejemplos, `form`, `todos` y los demás son stores creados con `store({ ... })`. `html` viene de `jods/html`.

## ¿Por qué no funciona? {#why}

### ¿Por qué mi elemento no muestra nada? {#nothing-shows}

- El archivo no se importa, falta `define()`, o el nombre no lleva guion.
- `render()` no devuelve nada: pasa con un `return` seguido de un salto de línea.
- Falla porque los datos aún no están, como en "Cannot read properties of null". Muestra [otra cosa hasta entonces](#load-data).

Mira la consola: en desarrollo, jods [nombra ahí algunos errores](https://jods.run/es/api-reference.md#development-hints). [Más](https://jods.run/es/guides/web-components.md#nothing-shows)

### Añadí un elemento o cambié un valor, y la página sigue mostrando el antiguo. ¿Por qué? {#no-update}

O cambiaste algo que no es el store, o `render()` no lee el store:

- **Un valor en una variable fuera de `render()`** no cambia nunca. Lee `app.count` dentro de `render()` o `computed()`.
- **Una copia:** `json(store)`, `[...store.items]` y `store.items.filter(...)` devuelven listas nuevas. Cambia `store.items` directamente.
- **El objeto que metiste:** después de `store.items.push(item)`, cambia `store.items.at(-1).done`, no `item.done`.
- **Una lista en `static props`:** si viene de un store, cámbiala, `card.items.push(x)`. Con `card.items = next`, solo el hijo muestra la lista nueva, y el padre conserva la antigua. Para sustituirla en los dos, pasa su dueño, `.cart=${cart}`, y escribe `cart.items = next`. Si la lista no viene de un store, asigna una nueva.
- **Un objeto en dos sitios,** como tras `list.selected = list.rows[0]`: tras recargar o deshacer son dos objetos, y un cambio en uno no se ve en el otro. [Guarda el id](#selected-item).
- **Un `Date`, `Map`, `Set` o una instancia de clase:** pon uno nuevo.
- **En React:** escribe en el store, no en lo que devolvió `useJods()`. [Más](https://jods.run/es/guides/framework-integrations.md#troubleshooting)

### Justo después de un cambio, mi código o mi prueba aún ve la página antigua. ¿Cuándo se actualiza? {#when-does-it-render}

El store cambia enseguida, y los valores `computed()` también. La página se actualiza justo cuando termina el código actual, con un solo render para todos los cambios. Para mirar la página desde tu código, haz antes `await Promise.resolve()`. Si un componente recibe props nuevas de otro, espera un poco más: `await new Promise(done => setTimeout(done))`. `onUpdate()` es distinto: se ejecuta enseguida, con cada escritura. [Más](https://jods.run/es/guides/state-update-flow.md)

### Mi efecto o mi render se ejecuta sin fin. ¿Qué hice mal? {#runs-forever}

Escribe algo que también lee, después de un `await`. Esa escritura lo inicia otra vez:

```js
onUpdate(page, async () => {
  const id = page.userId; // lo único que lee
  page.user = await loadUser(id); // bien: no lee page.user
});
```

No cargues datos en `render()`: cada respuesta vuelve a renderizar, y eso vuelve a cargar. Carga en `onconnect()`, en un manejador de eventos o en `onUpdate()` como arriba. Un valor que depende de otros va en `computed()`.

### La página muestra "[object Object]", o mi componente recibe texto en vez de mi objeto. ¿Por qué? {#object-object}

- Pasaste un objeto como atributo, y así llega como texto o no llega. Pon un punto delante: `` <user-card .user=${user}></user-card> ``, y añade `user` a `static props`.
- `render()` devolvió una lista. Ponla en una plantilla: `` return html`${rows}` ``.
- Escribiste `${user}` en vez de `${user.name}`.
- La página muestra el código de una función: con `const total = computed(...)`, escribe `${total()}`. En un store, `${cart.total}` es correcto.

En desarrollo, la consola [nombra algunos de estos errores](https://jods.run/es/api-reference.md#development-hints).

### Mi HTML aparece como texto, con las etiquetas a la vista. ¿Y es seguro el texto de los usuarios? {#html-as-text}

Sí, es seguro: el texto en una plantilla nunca se convierte en HTML. Para HTML en el que confías, pon la propiedad: `.innerHTML=${article.html}`. Limpia antes el HTML de otras personas, por ejemplo con DOMPurify. Revisa también los enlaces, porque `href=${url}` también acepta `javascript:...`: acepta solo direcciones que empiecen por `https://`.

### ¿`aria-expanded=${false}` escribe la palabra? {#aria-false}

Sí. Un atributo `aria-` escribe `true` y `false` como `"true"` y `"false"`. `null` y `undefined` siguen quitándolo. Los demás atributos siguen la regla de HTML: `false` los quita, y `true` pone un texto vacío. [Todos los tipos de valores](https://jods.run/es/guides/web-components-reference.md#html)

### Mi campo de edición muestra el texto del elemento anterior, o lo guarda en el equivocado. ¿Por qué? {#wrong-item}

El mismo campo muestra ahora otro elemento, y ha conservado lo escrito. Pon un `key`, en una lista y también cuando un mismo sitio muestra primero un elemento y luego otro:

```js
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Antes de la 5.0, este `key` solo funciona en su propio `` html`…` ``: `` <main>${html`<todo-edit key=…></todo-edit>`}</main> ``. [Más](https://jods.run/es/guides/web-components.md#props-or-state)

### Mi campo pierde el foco, o mis filas se mezclan. ¿Por qué? {#focus-lost}

Da a cada fila una clave: `` html`<li key=${item.id}>...</li>` ``. Usa un id, no la posición ni el texto. Deja también cada plantilla en un solo lugar: dos plantillas que parecen iguales son distintas, y cambiar de una a otra crea elementos nuevos. Con `jods/h`, crea los campos en `build()`. [Más](https://jods.run/es/guides/web-components.md#lists-and-inputs)

### Un botón de mi formulario, como Borrar, lo envía o recarga la página. ¿Por qué? {#page-reloads}

Todo botón dentro de un formulario lo envía. Uno que no debe hacerlo, como Borrar, necesita `type="button"`. Para los demás, pon `@submit=${save}` en el formulario: así jods evita la recarga, salvo que el formulario tenga `action` o `method`.

### Tras deshacer, o tras un cambio en otra pestaña, mi código cambia el elemento equivocado, o ninguno. ¿Por qué? {#same-objects}

**Guarda un id, no el objeto.** Después de deshacer, las listas y los objetos son nuevos: lo que escribas en un objeto que sacaste antes se pierde. Cuando otra pestaña cambia datos, los elementos de una lista se emparejan por posición. Si borra el primero, el objeto que tienes muestra ahora el siguiente, y cambiarías el elemento equivocado. Búscalo cada vez: `todos.items.find(item => item.id === selectedId)`.

### ¿Funciona en un servidor, o en pruebas? Me sale "HTMLElement is not defined". {#not-defined-on-server}

Los stores sí, los componentes necesitan un navegador. **En pruebas,** pon las variables globales de `linkedom` o `jsdom` antes de importar el componente, con `await import()`: [ejemplo](https://jods.run/es/guides/web-components.md#testing). Con Vitest, basta `environment: "jsdom"`. **En un servidor** puedes importar stores, `jods/html` y `jods/persist/local`, pero no `jods/element`. Carga el archivo de tus componentes solo en el navegador, por ejemplo en un efecto: `useEffect(() => { import("./user-card.js"); }, [])`. Allí tampoco existen `window` ni `localStorage`: `jods/persist/local` lo comprueba por ti, y el `jods/persist` completo no. [Más](https://jods.run/es/state-persistence.md#server-side-rendering-ssr)

### Tras renderizar en el servidor, el store está vacío en el navegador, o React avisa de la hidratación. ¿Por qué? {#hydration-warning}

El navegador tiene su propia copia del store, y su primer render debe mostrar lo mismo que el servidor. Para datos del servidor, usa lo que tu framework lleva al navegador, como `useLoaderData()`. Para datos guardados en el navegador, llama a `persist()` en un efecto, o usa `usePersist`, sin una línea `if (isLoading)`. Una fecha o un número al azar en el primer render también da el aviso. [React Router y Remix](https://jods.run/es/guides/remix-react-router.md), [datos guardados](https://jods.run/es/state-persistence.md#server-side-rendering-ssr)

## Empezar {#start}

### ¿Cómo lo instalo, con un bundler, desde un CDN o con un import map? {#install}

Con un bundler: `npm install jods`, y después sigue el [inicio rápido](https://jods.run/es/tutorials/quickstart.md). Tarda de 5 a 10 minutos.

Sin bundler: los archivos publicados son módulos normales del navegador. Añade un import map con `jods`, `jods/element` y las demás partes que uses, y escribe tu código en un `<script type="module">`. Copia la [página HTML que funciona](https://jods.run/es/tutorials/quickstart.md#no-build-html-note).

### ¿Qué navegadores y qué versión de Node necesita? {#browsers}

Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores, y Node 18 o posterior. Los import maps y `static styles` necesitan navegadores más nuevos: Safari 16.4, y Firefox 108 o 101. [Más](https://jods.run/es/intro.md)

### ¿Qué partes hay, y cuál necesito, `jods/html` o `jods/h`? {#which-part}

Empieza con `store`, y añade `jods/element` con `jods/html` para los componentes. `jods/persist/local` guarda, `jods/history` deshace. `jods/h` es solo para cuando el tamaño importa más que la comodidad: [diferencias](https://jods.run/es/guides/web-components.md#when-to-use-which). Solo descargas lo que importas. [Una opción para cada tarea](https://jods.run/es/guides/performance-best-practices.md)

### ¿Puedo usarlo con React, Preact, Vue o Svelte? {#frameworks}

Sí. React y Preact tienen un hook, `useJods(store)`. En Vue, Svelte y otros, usa un componente hecho con jods como una etiqueta HTML normal, o `onUpdate()`. [Más](https://jods.run/es/guides/framework-integrations.md)

### ¿En qué se diferencia de Lit, Redux, Zustand, MobX o signals, y cuándo no debería usarlo? {#compare}

Cambias un objeto normal, como en Valtio y MobX, sin acciones ni copias. Los componentes siguen cada store que leen, y vienen incluidos deshacer, guardar y sincronizar. Lit, Zustand y Preact Signals son más pequeños. Puedes [usar Lit y jods juntos](https://jods.run/es/guides/web-components-reference.md#lit). [Lado a lado](https://jods.run/es/comparison.md)

**No es para:** muchas personas que editan el mismo texto o la misma lista (usa Yjs o Automerge), ni un solo widget pequeño, donde el navegador solo es más ligero y más rápido. Además, jods es joven. [Más](https://jods.run/es/about.md)

### ¿Cuánto pesa y qué tan rápido es? {#size-and-speed}

Mira [cuánto añade cada parte a tu app](https://jods.run/es/bundle-size.md#adds) y los [benchmarks](https://jods.run/es/benchmarks.md), también donde jods pierde.

### ¿Cómo actualizo desde una versión anterior? {#upgrade}

Sigue [la guía para actualizar](https://jods.run/es/upgrading.md). Dice qué cambiar en cada versión.

### ¿Cómo ayudo a mi agente de código a escribir jods? {#agents}

Conecta el [servidor MCP](https://jods.run/es/tutorials/llm-portal.md#jods-mcp), o dale a leer `node_modules/jods/USAGE.md`, una página corta. Toda la documentación está en [llms.txt](https://jods.run/llms.txt).

## Datos en un store {#state}

### ¿Cómo cambio objetos y listas anidados? ¿Necesito copias? {#nested}

Sin copias. Cámbialos directamente: `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. En TypeScript, da su tipo a una lista vacía, o `push()` da un error: `store({ items: [] as Item[] })`. [Más](https://jods.run/es/guides/state-update-flow.md)

### ¿Cómo obtengo un total, un número de elementos, o una lista filtrada u ordenada? {#derived}

Usa `computed()`. Siempre está al día, y solo se vuelve a calcular cuando cambia algo que lee:

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

Para ordenar, ordena una copia: `[...cart.items].sort(...)`. Sin la copia, `sort()` cambia el store.

En TypeScript, ponlo en el objeto que das a `store()`, con el tipo que devuelve: `total: computed((): number => ...)`.

### ¿Cómo recuerdo qué elemento está seleccionado o abierto? {#selected-item}

Guarda su id, no el objeto:

```js
const list = store({
  rows: [{ id: 1, title: "Milk" }, { id: 2, title: "Bread" }],
  selectedId: 1,
});
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
```

Selecciona con `list.selectedId = row.id`. Léelo y cámbialo con `selected()`, como en `selected().title = "Oat milk"`. Es `undefined` cuando el elemento ya no existe.

Tras `list.selected = list.rows[0]`, un objeto está en dos sitios. Un cambio en uno se ve en el otro, pero solo hasta recargar o deshacer: entonces son dos objetos. Cuando alguien selecciona otra fila en otra pestaña o en otro equipo, `jods/persist/local` y `jods/sync` seleccionan esa fila también aquí. Hasta la 6.2.0 la escribían en la primera fila, y esa se perdía. `jods/persist/session` y `jods/persist/indexeddb` aún lo hacen al cargar la página. Antes de la 5.0, `subscribe()`, `json()` y `jods/sync` pueden perderse un cambio incluso antes.

### ¿Cómo ejecuto código cuando algo cambia, y cómo lo paro? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. Se ejecuta una vez ahora, y otra vez cuando cambia algo que leyó en `app`. Tomar una lista o un objeto sin leer los valores de dentro no oye esas escrituras anidadas. También sigue los valores sueltos que lee de otros stores, pero no `json(otro)`. Llama a `stop()` para terminar. Para enviar cambios a un servidor, salta la primera ejecución, o cada carga de la página envía una petición: `app.subscribe(send, { skipInitialCall: true })`. [Más](https://jods.run/es/api-reference.md#onupdate)

### ¿Cómo hago que varios cambios cuenten como uno? {#batch}

Un componente ya renderiza una sola vez. Para `onUpdate()`, usa `batch(board, () => { ... })` de `jods/batch`. El primer argumento es el store. Un turno ya es un paso de deshacer. En varios turnos, usa `history(board, { throttleMs })`. [Más](https://jods.run/es/batch.md)

### ¿Cómo vuelvo todo a los valores iniciales con un botón? {#reset}

Crea los valores iniciales en una función, para que cada vez sean nuevos:

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

Si no, se compartirían las mismas listas y objetos, y sus cambios se quedarían. Una clave que no está entre los valores iniciales se queda como está. Un turno ya es un paso de deshacer. Usa `batch()` para que `onUpdate` se ejecute una vez.

### Tras recargar, mi fecha es texto y mi Map está vacío. ¿Qué puede guardar un store? {#dates-and-maps}

Lo mejor es texto, números, listas y objetos normales. Tras guardar o sincronizar, una fecha es un texto, y un `Map` o `Set` es un objeto vacío. Deshacer los conserva (desde la versión 4.8). Así que guarda una fecha como texto o número. Además, un cambio dentro de una fecha, un `Map`, un `Set` o una instancia de clase no actualiza la página, salvo que [pongas uno nuevo](https://jods.run/es/api-reference.md#store). [Más](https://jods.run/es/state-persistence.md#what-is-saved)

### ¿Cómo obtengo una copia normal, para mostrarla en la consola o enviarla? {#plain-copy}

`json(cart)` devuelve un objeto normal, con los valores `computed()` incluidos. Para ver qué cambió entre dos copias, usa [`diff(before, after)`](https://jods.run/es/api-reference.md#diff).

### ¿Un store grande o varios? {#how-many-stores}

Uno por tema, cada uno en su archivo. Separa lo que vive de forma distinta: lo que se puede deshacer, lo que se guarda, y lo que pertenece solo a esta pestaña. [Más](https://jods.run/es/guides/complex-state-patterns.md)

### ¿Cómo cargo datos, muestro que están cargando, y cancelo si el usuario se va o cambia el id? {#load-data}

Empieza en `onconnect()`, y muestra otra cosa hasta que lleguen los datos:

```js
class UserPage extends JodsElement {
  async onconnect() {
    const { signal } = this;
    try {
      const response = await fetch("/api/user", { signal });
      if (!response.ok) throw new Error("Could not load the user");
      page.user = await response.json();
    } catch (error) {
      if (!signal.aborted) page.error = error.message;
    }
  }
  render() {
    return page.user ? html`<b>${page.user.name}</b>` : html`<p>${page.error || "Loading…"}</p>`;
  }
}
```

`this.signal` detiene la petición cuando se quita el elemento. Si un id puede cambiar, carga en `onUpdate()` y detén tú la petición anterior, para que no gane una respuesta antigua: [ejemplo](https://jods.run/es/guides/complex-state-patterns.md#load-data).

### ¿Cómo pruebo mi estado y mis componentes? {#testing}

El estado no necesita nada especial: crea un store nuevo en cada prueba, y llama a `localStorage.clear()` si lo guardas. Los componentes funcionan en Node con `linkedom` o `jsdom`, cuyas variables globales deben estar antes del import, o en un navegador real. Después de un clic, espera antes de mirar la página, o verás [la antigua](#when-does-it-render). [Más](https://jods.run/es/guides/web-components.md#testing)

## Componentes {#components}

### ¿Cómo paso datos a un componente? {#props}

Escribe las entradas con sus valores iniciales: `static props = { user: null, size: 40 }`. Pasa objetos, listas y funciones con un punto, `.user=${user}`, y recíbelos en `render({ user, size })`. Los textos y números también pueden ser atributos: `size="64"`. Un atributo booleano cuenta como verdadero si está presente, así que `disabled="false"` es verdadero. [Más](https://jods.run/es/guides/web-components.md#props)

### ¿Cuáles son los tipos correctos de TypeScript para `static props` y `render({ card })`? {#props-types}

Pon el tipo en los valores iniciales y úsalo en `render()`. Los manejadores de eventos no necesitan tipos:

```ts
class CardView extends JodsElement {
  static props = { card: null as Card | null, onPick: (_id: number): void => {} };
  render({ card, onPick }: typeof CardView.props) {
    return html`<button @click=${() => card && onPick(card.id)}>${card?.title}</button>`;
  }
}
```

Si otro código asigna las props, como `view.card = card`, escribe `extends JodsElement<typeof CardView.props>`. [Más](https://jods.run/es/guides/web-components-reference.md#static-props)

### ¿Cómo avisa un hijo a su padre, o cambia sus datos? Mi evento nunca llega. {#events}

Si los datos vienen de un store, cámbialos en el hijo. Pasa el objeto, `.todo=${todo}`, y escribe `todo.done = true`: [todo lo que lo muestra se actualiza](https://jods.run/es/guides/web-components.md#props-or-state). Si no, envía un evento:

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true, composed: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
```

El padre escucha con `@pick=${e => theme.color = e.detail}`. Sin `bubbles`, solo lo oye quien escucha en el propio hijo. Sin `composed`, no sale de un shadow root. [Más](https://jods.run/es/guides/web-components.md#events)

### ¿Cómo doy a cada elemento su propio estado? {#own-state}

Haz del store un campo de la clase: `state = store({ open: false })`, y léelo con `render({ state })`. Un store fuera de la clase lo comparten todos los elementos.

Los campos normales de clase como `open = false` no son reactivos. Pon el valor en un store. O llama a `this.update()` después de cada cambio en un campo normal. Para contabilidad que no debe volver a renderizar, usa `_field` o `#field`.

Solo en builds de desarrollo, si `render()` leyó el campo, después le asignaste un valor y no hubo un nuevo render, `jods/element` avisa una vez por clase y campo. Los cambios in situ como `this.items.push(x)` o `this.draft.text = "hi"` no generan aviso. El aviso añade 0 B en producción. [Más](https://jods.run/es/guides/web-components.md#own-fields-not-reactive)

### Mi CSS o Tailwind no hace nada en un componente. ¿Hay un shadow root? {#shadow-root}

Solo si escribiste `static shadow = true`. Entonces el CSS de la página queda fuera, y `static styles` es para el tuyo: va bien para widgets en páginas de otras personas. Sin esa línea, el componente es parte de la página: tu CSS y Tailwind funcionan en él, y `document.querySelector()` encuentra lo que hay dentro. Tailwind además tiene que leer los archivos con tus plantillas. [Más](https://jods.run/es/guides/web-components.md#styling)

### ¿Cómo muestro una lista donde se puede añadir, quitar y reordenar, o un texto si está vacía? {#lists}

Usa `.map()` con una clave: `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. Para una lista vacía, escribe `` ${todos.items.length ? rows : "Nothing yet"} ``. Para cambiarla, usa `push()` y `splice()`, o asigna una lista nueva. [Ejemplo completo](https://jods.run/es/guides/web-components.md#lists-and-inputs)

### ¿Cómo reordeno filas arrastrándolas? {#drag-and-drop}

Recuerda el id cuando empieza el arrastre, y mueve el elemento cuando se suelta. Un turno ya es un paso de deshacer. Usa `batch()` para que `onUpdate` no vea un movimiento a medias:

```js
import { batch } from "jods/batch";

let dragged;
function drop(index) {
  batch(todos, () => {
    const [item] = todos.items.splice(todos.items.findIndex(i => i.id === dragged), 1);
    todos.items.splice(index, 0, item);
  });
}

html`${todos.items.map((item, index) => html`
  <li key=${item.id} draggable="true" @dragstart=${() => dragged = item.id}
    @dragover=${e => e.preventDefault()} @drop=${() => drop(index)}>${item.text}</li>
`)}`;
```

Arrastrar así no funciona con el teclado, así que añade también botones para subir y bajar.

### ¿Cómo pongo el foco en un campo que acaba de aparecer? {#focus-new-field}

Cambia el store, y pon el foco cuando termine el render:

```js
class NameField extends JodsElement {
  edit() {
    form.editing = true;
    queueMicrotask(() => this.querySelector("input").focus());
  }
  render() {
    return form.editing
      ? html`<input value=${form.name} />`
      : html`<button @click=${() => this.edit()}>${form.name}</button>`;
  }
}
```

Con `static shadow`, usa `this.root.querySelector()`. Si el campo está en un componente hijo, usa allí [`onrender()`](https://jods.run/es/guides/web-components.md#after-render), y solo una vez: se ejecuta después de cada render. El atributo `autofocus` no basta: los navegadores lo ignoran cuando algo en la página ya tiene el foco.

### ¿Cómo abro un diálogo o un modal? {#dialog}

Usa el `<dialog>` del navegador. Se ocupa del foco y de Escape, y sigue abierto cuando el componente vuelve a renderizar:

```js
class HelpButton extends JodsElement {
  render() {
    return html`
      <button @click=${() => this.querySelector("dialog").showModal()}>Help</button>
      <dialog>
        <form method="dialog"><button>Close</button></form>
      </dialog>
    `;
  }
}
```

Para abrirlo desde otro código, a través de un store, usa [`onrender()`](https://jods.run/es/guides/web-components.md#after-render).

### ¿Cómo cambio entre páginas? ¿Hay un router? {#pages}

jods no tiene router. Para unas pocas páginas, guarda la dirección en un store. Así funcionan los enlaces y el botón Atrás:

```js
const nav = store({ page: location.hash });
addEventListener("hashchange", () => nav.page = location.hash);

class MyApp extends JodsElement {
  render() {
    return html`
      <a href="#">Home</a> <a href="#cart">Cart</a>
      ${nav.page === "#cart" ? html`<cart-page></cart-page>` : html`<home-page></home-page>`}
    `;
  }
}
```

Con más páginas, [pon las vistas en un objeto](https://jods.run/es/guides/complex-state-patterns.md#pages). Para direcciones sin `#`, o para cargar datos en cada página, usa un router, como [React Router](https://jods.run/es/guides/remix-react-router.md).

### ¿Cómo inicio y paro temporizadores, peticiones y eventos de la página? {#timers}

Inícialos en `onconnect()`, y pasa `{ signal: this.signal }` a `fetch` y `addEventListener`. Paran cuando se quita el elemento. Para un temporizador, guarda su número, `this.timer = setInterval(...)`, y llama a `clearInterval(this.timer)` en `ondisconnect()`. [Cuándo se ejecuta cada método](https://jods.run/es/guides/web-components-reference.md)

### ¿Cómo uso el HTML que ya hizo el servidor? {#server-html}

Si solo cambian algunas partes, busca esos elementos en `render()` y cámbialos. Entonces no necesitas una plantilla. [Las dos formas](https://jods.run/es/guides/web-components-reference.md#static-hydrate)

### Mi lista o mi página va lenta. ¿Qué reviso? {#slow}

Busca primero objetos y listas copiados, porque todo lo que los lee se renderiza. Después haz de cada fila su propio componente. [Más](https://jods.run/es/guides/performance-best-practices.md#rows)

## Formularios {#forms}

### ¿Cómo hago un formulario con un botón Guardar? Lo que escribo desaparece, o un select vuelve atrás. {#forms}

`.value=${...}` pone el valor del campo en cada render. Mientras un input tiene el foco y el valor enlazado es un número, jods conserva el texto escrito cuando ese texto sigue siendo el mismo número. Un valor que no es un número sigue poniendo el valor del campo. Un valor distinto del store suele sustituir el campo. En un formulario con un botón Guardar, usa `value=` y lee los campos al enviar. Así el texto escrito se queda, también cuando otra pestaña cambia el elemento:

```js
function save(event) {
  settings.name = event.target.elements.name.value;
  event.target.reset();
}

html`<form @submit=${save}>
  <input name="name" value=${settings.name} />
  <button>Save</button>
</form>`;
```

Tras `reset()`, los campos vuelven a seguir al store, así que guárdalos todos antes. Un `<textarea>` también acepta `value=` (antes de la 5.0, usa `.defaultValue=`), pero `${…}` entre sus etiquetas no muestra nada. En un select, usa `?selected=` en sus opciones. En una lista, pon un `key` a cada fila.

Sin un botón Guardar, escribe cada letra en el store: `` .value=${form.name} @input=${e => form.name = e.target.value} ``. [Más](https://jods.run/es/guides/web-components.md#form-fields)

### ¿Cómo reviso un formulario, muestro errores y evito que se envíe dos veces? {#form-errors}

Pon los errores en un `computed()`, y seguirán cada letra. [A mano](https://jods.run/es/guides/complex-state-patterns.md), o [con Zod](https://jods.run/es/zod-integration.md).

Para que no se envíe dos veces, pon `form.busy = true` antes de la petición y `false` en `finally`, y escribe `` <button ?disabled=${form.busy}>Send</button> ``. Entonces Enter tampoco envía. Aun así, tu servidor debería comprobar los duplicados.

## Deshacer {#undo}

### ¿Cómo añado deshacer y rehacer? Deshace letra por letra, o vacía mis datos. {#add-undo}

```js
import { history } from "jods/history";

const boardHistory = history(board);
```

Después llama a `boardHistory.undo()` y `boardHistory.redo()`. Para los botones, usa `?disabled=${!boardHistory.canUndo}`, leído del historial cada vez.

- **Letra por letra:** lo que alguien escribe en un campo es un solo paso, hasta una pausa de un segundo u otro cambio. Necesita jods 4.7 o posterior.
- **Datos vacíos:** la carga de los datos guardados contó como un cambio. Llama primero a `persist()` y después a `history()`.
- **Varios cambios en un paso:** un turno ya es un paso. En varios turnos, `history(store, { throttleMs })`.

[Ejemplo](https://jods.run/es/time-travel-debugging.md#undo)

### ¿Hasta dónde llega deshacer, y quita también los cambios de otras pestañas o personas? {#undo-limit}

50 pasos: por defecto se conservan 50 pasos de deshacer. Para tener más, usa `history(board, { maxEntries: 200 })`. Tras recargar, los pasos se pierden.

Deshacer se guarda y llega a otras pestañas como cualquier cambio, y sus cambios son pasos aquí. **Por eso `undo()` quita el último cambio del store, también si lo hizo otra persona, y desaparece para todos.** Pon en otro store, con su propia clave, lo que no debe deshacerse junto.

### ¿Cómo veo estados anteriores, o qué cambió, mientras depuro? {#debug-history}

Para ver cada cambio, usa `onUpdate(cart, () => console.log(json(cart)))`. Para deshacer al depurar, carga `history(cart)` solo en desarrollo, y usa `cartHistory.undo()`, `cartHistory.travelTo(0)` o `${cartHistory.currentIndex} / ${cartHistory.length}` en la consola. [Más](https://jods.run/es/time-travel-debugging.md#only-in-development)

## Guardar y pestañas {#saving}

### ¿Cómo conservo los datos tras una recarga, solo hasta cerrar la pestaña, o en mi servidor? {#keep-data}

`persist(settings, "app-settings")`, una vez, junto al store. Carga ahora y guarda después de cada cambio. El import dice dónde:

- `jods/persist/local`: se queda, y las otras pestañas abiertas lo siguen
- `jods/persist/session`: solo hasta cerrar la pestaña
- `jods/persist/indexeddb`: para muchos datos. Espera con `await` antes de cambiar el store
- el `jods/persist` completo: para [tu servidor](https://jods.run/es/storage-adapters.md#web-api-storage-adapter) o datos cifrados. Se llama de otra forma

[Compáralos](https://jods.run/es/state-persistence.md#which-one)

### Mis datos cambian de forma, o los guardados son incorrectos. ¿Qué pasa con ellos? {#new-shape}

Las claves nuevas reciben su valor inicial. Para otros cambios, sube `version` y convierte los datos antiguos en `migrate(old)`. Con una `version` nueva y sin `migrate`, los datos guardados se descartan. [Más](https://jods.run/es/state-persistence.md#lean-local-and-session-helpers)

Si `validate` dice que no, tus valores iniciales se quedan, y los datos guardados también, hasta que tu app cambia algo. Entonces `jods/persist/local` los copia antes a `<key>.backup`. La primera copia nunca se sobrescribe: una posterior va a `<key>.backup2`, que guarda la última. [Más](https://jods.run/es/state-persistence.md#validate-local)

### Borré un ajuste, y tras recargar vuelve a estar. ¿Por qué? {#deleted-comes-back}

Tu valor inicial todavía lo tiene. Cuando jods carga, una clave que falta en los datos guardados recibe su valor inicial. Ponla en `null` en vez de borrarla, o empieza con un objeto vacío, como `colors: {}`. El `jods/persist` completo sustituye enteros los objetos anidados, así que allí una clave anidada sigue borrada. Los elementos quitados de una lista no vuelven nunca. [Más](https://jods.run/es/state-persistence.md#merge)

### El almacenamiento está lleno o bloqueado: ¿error o silencio? {#storage-full}

En la consola, una vez. `jods/persist/local` y el `jods/persist` completo lo hacen desde la 4.8, `jods/persist/session` y `jods/persist/indexeddb` desde la 4.9. La app sigue funcionando, y el cambio se queda en la página. jods lo intenta otra vez en el siguiente cambio, pero tras recargar se pierde lo que no se guardó. Para avisar a la gente, usa `persist(todos, "todos", { onError: () => (page.warning = "No guardado"), onSave: () => (page.warning = "") })`. `onError` se llama en cada guardado que falla, y `onSave` tras cada guardado que funciona. Si el navegador bloquea el almacenamiento, las versiones pequeñas no hacen ni dicen nada. [Más](https://jods.run/es/state-persistence.md#error-handling)

### Dos pestañas escriben a la vez: ¿quién gana? {#two-tabs}

Con `jods/persist/local`, los dos cambios se quedan si están en lugares distintos, también en una misma lista (desde la 4.9): alguien escribe en un elemento, y la otra pestaña añade uno. Si en unos 100 ms las dos cambian el mismo elemento, las dos añaden uno, o una añade, quita o mueve un elemento que está antes del que cambia la otra, gana el último guardado para toda la clave de primer nivel, y uno de los dos cambios se pierde. Si una pestaña ya guardó antes de que la otra cambie algo, los dos se quedan. El `jods/persist` completo no mezcla: ahí gana el último guardado en todo. [Más](https://jods.run/es/state-persistence.md#which-one)

### ¿Cómo guardo solo algunos campos, o dejo fuera los secretos? {#save-some}

`persist(settings, "app-settings", { exclude: ["token"] })`, o `include`. No guardes nunca contraseñas ni tokens: cualquier script de la página puede leerlos. [Claves anidadas](https://jods.run/es/state-persistence.md#selective-persistence)

### ¿Cómo guardo dos stores en una sola entrada del almacenamiento? {#stores-together}

Con el `jods/persist` completo: `persist(localStorage, [user, cart], { key: "my-app" })`. Los stores no deben tener en común ninguna clave de primer nivel. [Más](https://jods.run/es/state-persistence.md#multiple-stores)

Con las versiones pequeñas, como `jods/persist/local`, da a cada store su propio nombre. Con un solo nombre, sus datos se mezclan o se pierden.

### ¿Cómo guardo con menos frecuencia, por ejemplo mientras alguien arrastra? {#save-less-often}

Muchas veces no hace falta nada: jods guarda cuando no ha cambiado nada durante 100 ms, así que un arrastre continuo se guarda una vez, al final. `debounceMs: 3000` espera más.

Para guardar cada tres segundos mientras sigue habiendo cambios, usa el `jods/persist` completo: `persist(localStorage, board, { key: "board", throttleMs: 3000 })`. Cuando la página se cierra o se oculta, un cambio pendiente se guarda enseguida. [Más](https://jods.run/es/state-persistence.md#configuration-options)

### ¿Cómo borro los datos guardados, por ejemplo al cerrar sesión? {#delete-saved}

Llama primero a la función que devolvió `persist()`, y después a `clearPersisted(localStorage, "app-settings")` de `jods/persist`. En el otro orden, un cambio pendiente se vuelve a guardar. La página aún muestra los datos: entre las dos llamadas, vuelve el store [a sus valores iniciales](#reset). [Más](https://jods.run/es/state-persistence.md#helper-functions)

## Datos en vivo {#live}

### ¿Cómo comparto un store entre personas, dispositivos o pestañas, también sin WebSockets? {#share}

`sync(socket, board)` de `jods/sync` envía los cambios y aplica los que llegan. Si solo deben seguirse las pestañas de un navegador, basta con `jods/persist/local`. Puedes usar los dos en un mismo store: mientras `sync()` está activo, `persist/local` sigue guardando en `localStorage` pero no toma valores de otras pestañas, ni por eventos de storage ni al guardar, así que un cambio tiene un solo camino. El `jods/persist` completo también funciona con `jods/sync` y nunca toma de otras pestañas.

Server-Sent Events con `fetch`, Socket.io, workers e iframes también funcionan: [ejemplos](https://jods.run/es/sync/api-reference.md#transports). [Más](https://jods.run/es/sync/framework-integration.md)

### Con sync, ¿qué pueden cambiar otros, y qué pasa si dos cambian lo mismo o se corta la conexión? {#sync-rules}

- **Qué pueden cambiar otros:** solo `protect({ allowKeys: ["tasks"] })` de `jods/sync/protect`. Revisa lo que llega con `validateSchema`, y también en tu servidor.
- **Dos personas a la vez:** si cambian el mismo valor o la misma lista, **pueden acabar con datos distintos.** Da a cada persona su propia clave, o guarda los elementos por id en un objeto.
- **Un corte:** tus cambios esperan hasta que el socket se abre de nuevo. Un `WebSocket` del navegador no se vuelve a abrir solo, así que usa uno que lo haga. Lo que otros enviaron mientras tanto no vuelve a llegar, así que carga el estado actual.

[Más](https://jods.run/es/sync/api-reference.md#guarantees)

### ¿Cómo muestro una respuesta de IA o datos rápidos en vivo mientras llegan, y dejo que la gente pare? {#streaming}

`stream()` de `jods/stream` pone cada parte en el store. Un botón Parar debe llamar a la función que devolvió y también abortar el `fetch`. Si los datos llegan demasiado rápido, `throttleMs: 200` los reúne y los aplica juntos. No se pierde nada. [Ejemplo](https://jods.run/es/streaming.md)

## Idiomas, Remix y React Router {#more}

### ¿Cómo traduzco mi app? {#translate}

`jods/i18n`: guarda el idioma y los textos en un store, y llama a `t("hello")` al renderizar. También da formato a fechas, dinero y plurales. Un texto que falta viene del idioma `fallback`, o muestra su clave. [Más](https://jods.run/es/i18n.md)

### ¿Cómo uso jods con loaders, actions y formularios en React Router o Remix? {#loaders}

Lo que está en el servidor pasa por el `loader` y la `action` de una ruta, sin jods. Un borrador, o lo que está abierto en la página, va en un `store()`, y `useJods()` de `jods/react` lo lee. [Un formulario con borrador, y un store para varias páginas](https://jods.run/es/guides/remix-react-router.md). Desde la 5.0, `jods/react-router` y `jods/remix` ya no existen: [qué usar ahora](https://jods.run/es/guides/remix-react-router.md#from-version-4)

### ¿Cómo separo los datos de distintos usuarios en el servidor? {#users-apart}

Un store en un módulo del servidor lo comparten todos los visitantes, así que nunca escribas en él ahí. Guarda los datos en una base de datos y pásalos a la página con tu framework, por ejemplo con un `loader`. Todo lo que recibe una página se puede leer en el navegador, así que deja fuera los secretos. [Más](https://jods.run/es/guides/framework-integrations.md#on-a-server)
