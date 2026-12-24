---
title: Preguntas y respuestas
description: Respuestas cortas a lo que preguntan las personas y los agentes de código cuando crean con jods
---

# ❓ Preguntas y respuestas

Cada respuesta se entiende sola, así que puedes leer solo la que necesitas. ¿Falta algo? [Pregunta aquí](https://github.com/clamstew/jods/issues/426).

En los ejemplos, `form`, `todos` y los demás son stores creados con `store({ ... })`. `html` viene de `jods/html`.

## ¿Por qué no funciona? {#why}

### ¿Por qué mi elemento no muestra nada? {#nothing-shows}

Lo habitual: el archivo no se importa, falta `define()` o su nombre no lleva guion, `render()` no devuelve nada, o falla porque los datos aún no están. Revisa las [cuatro causas](./guides/web-components#nothing-shows), y mira la consola: en desarrollo, jods [nombra ahí algunos errores](./api-reference#development-hints).

### Añadí un elemento o cambié un valor, y la página no cambió. ¿Por qué? {#no-update}

Seguramente cambiaste algo que no es el store:

- **Una copia:** `json(store)`, `[...store.items]` y `store.items.filter(...)` devuelven listas nuevas. Cambia `store.items` directamente.
- **El objeto que metiste:** después de `store.items.push(item)`, cambia `store.items.at(-1).done`, no `item.done`.
- **Una lista en `static props` que no viene de un store:** asigna una nueva, `card.items = [...card.items, x]`. Con una lista de un store, usa `card.items.push(x)`.
- **Un `Date`, `Map`, `Set` o una instancia de clase:** pon uno nuevo.
- **En React:** escribe en el store, no en lo que devolvió `useJods()`. [Más](./guides/framework-integrations#troubleshooting)

### Saqué un valor a una variable y ahora nunca cambia. ¿Por qué? {#variable-never-changes}

Un texto, un número o un booleano en una variable es una copia. Lee `app.count` donde lo necesites, dentro de `render()` o `computed()`. [Más, también sobre objetos](./fine-grained-reactivity)

### Mi componente no sigue al store. ¿Por qué? {#component-does-not-follow}

Un componente sigue lo que `render()` lee de un store. No sigue un valor leído fuera de `render()`, ni `json(store)` dentro de él. Lee el store directamente: `${app.items.length}`. [Más](./guides/performance-best-practices)

### Mi efecto o mi render se ejecuta sin fin. ¿Qué hice mal? {#runs-forever}

Escribe algo que también lee, después de un `await`. Esa escritura lo inicia otra vez:

```js
onUpdate(page, async () => {
  const id = page.userId; // lo único que lee
  page.user = await loadUser(id); // bien: no lee page.user
});
```

No cargues datos en `render()`: cada respuesta vuelve a renderizar, y eso vuelve a cargar. Carga en `onconnect()`, en un manejador de eventos o en `onUpdate()` como arriba. Un valor que depende de otros va en `computed()`.

### ¿Funciona en un servidor (SSR)? Me sale "HTMLElement is not defined". {#not-defined-on-server}

Los stores sí, los componentes necesitan un navegador. En un servidor puedes importar stores, `jods/html` y `jods/persist/local`, pero no `jods/element`. Carga el archivo de tus componentes solo en el navegador, por ejemplo en un efecto: `useEffect(() => { import("./user-card.js"); }, [])`. Allí tampoco existen `window` ni `localStorage`: `jods/persist/local` lo comprueba por ti, y el `jods/persist` completo no. [Más](./state-persistence#server-side-rendering-ssr)

### React avisa de la hidratación: servidor y navegador no coinciden. ¿Por qué? {#hydration-warning}

El primer render en el navegador debe mostrar lo mismo que el servidor. Los datos guardados, una fecha o un número al azar lo hacen distinto. Para datos guardados en React, cárgalos después del primer render con `usePersist`, sin una línea `if (isLoading)`. En React Router y Remix, llena los stores con `rehydrateClient()` antes de `hydrateRoot()`. [Datos guardados](./state-persistence#server-side-rendering-ssr), [React Router](./react-router/index.md#hydration)

### Mi HTML aparece como texto, con las etiquetas a la vista. ¿Cómo lo muestro como HTML? {#html-as-text}

Una plantilla siempre muestra el texto como texto. Para HTML en el que confías, pon la propiedad: `.innerHTML=${article.html}`. Limpia antes el texto de otras personas. [Ejemplo](./guides/web-components)

### La página muestra "[object Object]" o el código de una función. ¿Por qué? {#object-object}

- `render()` devolvió una lista. Ponla en una plantilla: `` return html`${rows}` ``.
- Escribiste `${user}` en vez de `${user.name}`.
- Con `const total = computed(...)`, escribe `${total()}`. En un store, `${cart.total}` es correcto.

En desarrollo, la consola [nombra el primer error y el último](./api-reference#development-hints).

### `aria-expanded=${false}` no está en la página. ¿Por qué? {#aria-false}

`false` quita un atributo, y `true` lo pone con un texto vacío. Un atributo `aria-` necesita la palabra, así que escribe `` aria-expanded=${String(menu.open)} ``. [Todos los tipos de valores](./guides/web-components-reference#html)

### Lo que escribí desaparece, o un select vuelve atrás. ¿Por qué? {#typed-text-gone}

`.value=${...}` vuelve a poner el valor del campo en cada render. Hay dos soluciones: guarda cada letra en el store, con `` @input=${e => form.name = e.target.value} ``, o pon solo el valor inicial y lee el campo al enviar. Para eso, usa `value=` en un input, `.defaultValue=` en un textarea y `?selected=` en las opciones de un select. [Más](./guides/web-components#form-fields)

### Mi campo de edición muestra el texto del elemento anterior, o lo guarda en el equivocado. ¿Por qué? {#wrong-item}

El mismo campo muestra ahora otro elemento, y ha conservado lo escrito. Pon un `key`, en una lista y también cuando un mismo sitio muestra primero un elemento y luego otro:

```js
html`<main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>`;
```

Aquí el `key` solo funciona en su propio `` html`…` `` dentro de `${…}`, como arriba. [Más](./guides/web-components#props-or-state)

### Mi campo pierde el foco, o mis filas se mezclan. ¿Por qué? {#focus-lost}

Da a cada fila una clave: `` html`<li key=${item.id}>...</li>` ``. Usa un id, no la posición. Deja también cada plantilla en un solo lugar: dos plantillas que parecen iguales son distintas, y cambiar de una a otra crea elementos nuevos. Con `jods/h`, crea los campos en `build()`. [Más](./guides/web-components#lists-and-inputs)

### Un botón de mi formulario, como Borrar, lo envía o recarga la página. ¿Por qué? {#page-reloads}

Todo botón dentro de un formulario lo envía. Uno que no debe hacerlo, como Borrar, necesita `type="button"`. Para los demás, pon `@submit=${save}` en el formulario: así jods evita la recarga, salvo que el formulario tenga `action` o `method`.

### Deshacer trae de vuelta los valores iniciales vacíos. ¿Por qué? {#undo-empty}

La carga de los datos guardados contó como un cambio. Llama primero a `persist(todos, "todos")` y después a `history(todos)`.

## Empezar {#start}

### ¿Cómo lo instalo y escribo un primer componente? {#first-component}

`npm install jods`, y después sigue el [inicio rápido](./tutorials/quickstart). Tarda de 5 a 10 minutos.

### ¿Funciona sin bundler, desde un CDN o con un import map? {#no-bundler}

Sí. Los archivos publicados son módulos normales del navegador. Añade un import map con `jods`, `jods/element` y las demás partes que uses, y escribe tu código en un `<script type="module">`. Copia la [página HTML que funciona](./tutorials/quickstart#no-build-html-note).

### ¿Qué navegadores y qué versión de Node necesita? {#browsers}

Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores, y Node 18 o posterior. Los import maps y `static styles` necesitan navegadores más nuevos: Safari 16.4, y Firefox 108 o 101. [Más](./intro)

### ¿Qué partes hay, y cuál necesito? {#which-part}

Empieza con `store`, y añade `jods/element` con `jods/html` para los componentes. `jods/persist/local` guarda, `jods/history` deshace. Solo descargas lo que importas. [Una opción para cada tarea](./guides/performance-best-practices)

### ¿Puedo usarlo con React, Preact, Vue o Svelte? {#frameworks}

Sí. React y Preact tienen un hook, `useJods(store)`. En Vue, Svelte y otros, usa un componente hecho con jods como una etiqueta HTML normal, o `onUpdate()`. [Más](./guides/framework-integrations)

### ¿Cuándo no debería usar jods? {#when-not}

Cuando muchas personas editan el mismo texto o la misma lista, usa Yjs o Automerge. Para un solo widget pequeño, el navegador solo es más ligero y más rápido. Además, jods es joven. [Más](./about)

### ¿En qué se diferencia de Lit? {#lit}

Las plantillas se parecen. Lit es más pequeño, y el store para el estado compartido lo pones tú. En jods, los componentes siguen cada store que leen, y vienen incluidos deshacer, guardar y sincronizar. También puedes [usar los dos juntos](./guides/web-components-reference#lit). [Más](./comparison#closest)

### ¿En qué se diferencia de Redux, Zustand, MobX, Valtio o signals? {#other-stores}

En jods cambias un objeto normal, como en Valtio y MobX, sin acciones ni copias. Zustand y Preact Signals son más pequeños y más rápidos en cambios simples. [Lado a lado](./comparison)

### ¿Cuánto pesa y qué tan rápido es? {#size-and-speed}

Mira [cuánto añade cada parte a tu app](./bundle-size#adds) y los [benchmarks](./benchmarks), también donde jods pierde.

### ¿Cómo actualizo desde una versión anterior? {#upgrade}

Sigue [la guía para actualizar](./upgrading). Dice qué cambiar en cada versión.

### ¿Cómo ayudo a mi agente de código a escribir jods? {#agents}

Conecta el [servidor MCP](./tutorials/llm-portal#jods-mcp), o dale a leer `node_modules/jods/USAGE.md`, una página corta. Toda la documentación está en [llms.txt](https://jods.run/llms.txt).

## Datos en un store {#state}

### ¿Cómo cambio objetos y listas anidados? ¿Necesito copias? {#nested}

Sin copias. Cámbialos directamente: `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. En TypeScript, da su tipo a una lista vacía, o `push()` da un error: `store({ items: [] as Item[] })`. [Más](./guides/state-update-flow)

### ¿Cómo obtengo un total, un número de elementos o una lista filtrada? {#derived}

Usa `computed()`. Siempre está al día, y solo se vuelve a calcular cuando cambia algo que lee:

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

En TypeScript, ponlo en el objeto que das a `store()`, con el tipo que devuelve: `total: computed((): number => ...)`.

### Justo después de un cambio, mi código o mi prueba aún ve la página antigua. ¿Cuándo se actualiza? {#when-does-it-render}

El store cambia enseguida, y los valores `computed()` también. La página se actualiza justo cuando termina el código actual, con un solo render para todos los cambios. Para mirar la página desde tu código, haz antes `await Promise.resolve()`. Si un componente recibe props nuevas de otro, espera un poco más: `await new Promise(done => setTimeout(done))`. `onUpdate()` es distinto: se ejecuta enseguida, con cada escritura. [Más](./guides/state-update-flow)

### ¿Cómo ejecuto código cuando algo cambia, y cómo lo paro? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. Se ejecuta una vez ahora, y otra vez cuando cambia algo que leyó en `app`. No sigue a otros stores que lea. Llama a `stop()` para terminar. Para enviar cambios a un servidor, salta la primera ejecución, o cada carga de la página envía una petición: `app.subscribe(send, { skipInitialCall: true })`. [Más](./api-reference#onupdate)

### ¿Cómo hago que varios cambios cuenten como uno? {#batch}

Un componente ya renderiza una sola vez. Para `onUpdate()` y deshacer, usa `batch(board, () => { ... })` de `jods/batch`. El primer argumento es el store. [Más](./batch)

### ¿Cómo vuelvo todo a los valores iniciales con un botón? {#reset}

Crea los valores iniciales en una función, para que cada vez sean nuevos:

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

Si no, se compartirían las mismas listas y objetos, y sus cambios se quedarían. Una clave que no está entre los valores iniciales se queda como está. Para un solo paso de deshacer, ponlo en `batch()`.

### Tras recargar, mi fecha es texto y mi Map está vacío. ¿Qué puede guardar un store? {#dates-and-maps}

Lo mejor es texto, números, listas y objetos normales. Tras guardar, sincronizar o deshacer, una fecha es un texto, y un `Map` o `Set` es un objeto vacío. Así que guarda una fecha como texto o número. Además, un cambio dentro de una fecha, un `Map`, un `Set` o una instancia de clase no actualiza la página, salvo que [pongas uno nuevo](./api-reference#store). [Más](./state-persistence#what-is-saved)

### ¿Cómo obtengo una copia normal, para mostrarla en la consola o enviarla? {#plain-copy}

`json(cart)` devuelve un objeto normal, con los valores `computed()` incluidos. Para ver qué cambió entre dos copias, usa [`diff(before, after)`](./api-reference#diff).

### ¿Un store grande o varios? {#how-many-stores}

Uno por tema, cada uno en su archivo. Separa lo que vive de forma distinta: lo que se puede deshacer, lo que se guarda, y lo que pertenece solo a esta pestaña. [Más](./guides/complex-state-patterns)

### ¿Cómo cargo datos con un indicador de carga, e ignoro una respuesta antigua cuando cambia el id? {#load-data}

Llama a la función de carga en `onUpdate()`, y para la petición anterior con un `AbortController` antes de empezar otra. Copia el [ejemplo](./guides/complex-state-patterns#load-data), con estados de carga y de error.

### ¿Cómo pruebo mi estado y mis componentes? {#testing}

El estado no necesita nada especial: crea un store nuevo en cada prueba. Los componentes funcionan en Node con `linkedom` o `jsdom`, o en un navegador real. Después de un clic, espera antes de mirar la página, o verás [la antigua](#when-does-it-render). [Más](./guides/web-components#testing)

## Componentes {#components}

### ¿Cómo paso datos a un componente? {#props}

Escribe las entradas con sus valores iniciales: `static props = { user: null, size: 40 }`. Pasa objetos, listas y funciones con un punto, `.user=${user}`, y recíbelos en `render({ user, size })`. Los textos y números también pueden ser atributos: `size="64"`. Un atributo booleano cuenta como verdadero si está presente, así que `disabled="false"` es verdadero. [Más](./guides/web-components#props)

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

Si otro código asigna las props, como `view.card = card`, escribe `extends JodsElement<typeof CardView.props>`. [Más](./guides/web-components-reference#static-props)

### ¿Cómo avisa un componente a su padre de que pasó algo? {#events}

Si los dos usan el mismo store, cambia el store. Si no, envía un evento con `dispatchEvent()` y escúchalo con `@pick=${...}`. [Ejemplo](./guides/web-components#events)

### ¿Puede un hijo cambiar los datos de su padre? {#child-changes-data}

Sí. Pasa el objeto del store, `.todo=${todo}`, y cámbialo en el hijo: `todo.done = !todo.done`. Todo lo que lo muestra se actualiza. [Más](./guides/web-components#props-or-state)

### ¿Cómo doy a cada elemento su propio estado? {#own-state}

Haz del store un campo de la clase: `state = store({ open: false })`, y léelo con `render({ state })`. Un store fuera de la clase lo comparten todos los elementos.

### Mi CSS o Tailwind no hace nada en un componente. ¿Hay un shadow root? {#shadow-root}

Solo si escribiste `static shadow = true`. Entonces el CSS de la página queda fuera, y `static styles` es para el tuyo: va bien para widgets en páginas de otras personas. Sin esa línea, el componente es parte de la página: tu CSS y Tailwind funcionan en él, y `document.querySelector()` encuentra lo que hay dentro. Tailwind además tiene que leer los archivos con tus plantillas. [Más](./guides/web-components#styling)

### ¿Cómo muestro una lista donde se puede añadir, quitar y reordenar? {#lists}

Usa `.map()` con una clave: `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. Después usa `push()` y `splice()`, o asigna una lista nueva. [Ejemplo completo](./guides/web-components#lists-and-inputs)

### ¿Cómo reordeno filas arrastrándolas? {#drag-and-drop}

Recuerda el id cuando empieza el arrastre, y mueve el elemento cuando se suelta. Con `batch()`, es un solo paso de deshacer:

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

Con `static shadow`, usa `this.root.querySelector()`. Si el campo está en un componente hijo, usa allí [`onrender()`](./guides/web-components#after-render), y solo una vez: se ejecuta después de cada render. El atributo `autofocus` no basta: los navegadores lo ignoran cuando algo en la página ya tiene el foco.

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

Para abrirlo desde otro código, a través de un store, usa [`onrender()`](./guides/web-components#after-render).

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

Para direcciones sin `#`, o para cargar datos en cada página, usa un router, como [React Router](./react-router/index.md).

### ¿Es seguro mostrar texto escrito por usuarios? {#user-text}

Sí. El texto en una plantilla nunca se convierte en HTML. Dos lugares los debes revisar tú: `.innerHTML=`, y los enlaces, porque `href=${url}` también acepta `javascript:...`. Acepta solo direcciones que empiecen por `https://`.

### ¿Cómo inicio y paro temporizadores, peticiones y eventos de la página? {#timers}

Inícialos en `onconnect()`, y pasa `{ signal: this.signal }` a `fetch` y `addEventListener`. Paran cuando se quita el elemento. Borra un temporizador en `ondisconnect()`. [Cuándo se ejecuta cada método](./guides/web-components-reference)

### `jods/html`, `jods/h` o elementos normales: ¿cuál uso? {#html-or-h}

`jods/html`, salvo que el tamaño te importe más que la comodidad. [Tamaños y diferencias](./guides/web-components#when-to-use-which)

### ¿Cómo uso el HTML que ya hizo el servidor? {#server-html}

Si solo cambian algunas partes, busca esos elementos en `render()` y cámbialos. Entonces no necesitas una plantilla. [Las dos formas](./guides/web-components-reference#static-hydrate)

### Mi lista o mi página va lenta. ¿Qué reviso? {#slow}

Busca primero objetos y listas copiados, porque todo lo que los lee se renderiza. Después haz de cada fila su propio componente. [Más](./guides/performance-best-practices#rows)

## Formularios {#forms}

### ¿Cómo hago un formulario con un botón Guardar? {#save-button}

Pon los valores iniciales con `value=`, y lee los campos al enviar. Lo que alguien escribe se queda, también cuando el formulario vuelve a renderizar:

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

Tras `reset()`, el campo vuelve a mostrar los cambios posteriores del store. Restablece todos los campos del formulario, así que guárdalos todos antes. En un `<textarea>`, usa `.defaultValue=`, porque no tiene atributo `value`. [También con un select](./guides/web-components#form-fields)

### ¿Cómo reviso un formulario y muestro errores? {#form-errors}

Pon los errores en un `computed()`, y seguirán cada letra. [A mano](./guides/complex-state-patterns), o [con Zod](./zod-integration).

### ¿Cómo evito que un formulario se envíe dos veces? {#sent-twice}

Pon `form.busy = true` antes de la petición y `false` en `finally`, y escribe `` <button ?disabled=${form.busy}>Send</button> ``. El botón está desactivado antes de que llegue el siguiente clic, y Enter tampoco envía. Aun así, tu servidor debería comprobar los duplicados.

## Deshacer {#undo}

### ¿Cómo añado deshacer y rehacer? {#add-undo}

`const boardHistory = history(board)` de `jods/history`. Después llama a `boardHistory.undo()` y `boardHistory.redo()`. Para los botones, usa `?disabled=${!boardHistory.canUndo}`. Desde la 4.6, `const { undo, redo } = history(board)` también funciona. Pero lee `canUndo` y `canRedo` del historial cada vez: una copia no cambia nunca. [Ejemplo](./time-travel-debugging#undo)

### ¿Cómo hago que escribir rápido sea un solo paso de deshacer? {#undo-typing}

`history(note, { throttleMs: 300 })`. Si no, cada letra es un paso. Los 300 ms cuentan desde la primera letra, no desde una pausa, así que un texto más largo da varios pasos. Llama a `noteHistory.flush()` cuando el campo pierde el foco. [Más](./time-travel-debugging#steps)

### ¿Hay un límite de pasos de deshacer, y sobreviven a una recarga? {#undo-limit}

Puedes volver 49 pasos: se conservan 50 estados, y uno de ellos es el actual. Para tener más, usa `history(board, { maxEntries: 200 })`. Tras recargar, los datos siguen ahí si los guardas, pero los pasos de deshacer se pierden.

### ¿También se guarda un deshacer? ¿Un cambio de otra pestaña es aquí un paso de deshacer? {#undo-and-tabs}

Sí a las dos. Deshacer es un cambio como cualquier otro, así que `persist()` lo guarda y las otras pestañas lo reciben. Un cambio de otra pestaña o persona es aquí un paso más. **Por eso `undo()` quita el último cambio del store, también si lo hizo otra persona, y desaparece para todos.** Separa lo que no debe deshacerse junto: ponlo en otro store, con su propia clave.

### ¿Los objetos siguen siendo los mismos después de deshacer, o cuando otra pestaña los cambia? {#same-objects}

No siempre, así que **guarda un id, no el objeto.** Después de deshacer, las listas y los objetos son nuevos: lo que escribas en un objeto que sacaste antes se pierde. Cuando otra pestaña cambia datos, los elementos de una lista se emparejan por posición. Si borra el primero, el objeto que tienes muestra ahora el siguiente, y cambiarías el elemento equivocado. Búscalo cada vez: `todos.items.find(item => item.id === selectedId)`.

### ¿Cómo miro estados anteriores mientras depuro? {#debug-history}

Carga `history(cart)` solo en desarrollo, y usa `cartHistory.entries` y `cartHistory.travelTo(0)` en la consola. [Más](./time-travel-debugging#only-in-development)

## Guardar y pestañas {#saving}

### ¿Cómo conservo los datos tras una recarga? {#keep-data}

`persist(settings, "app-settings")` de `jods/persist/local`, una vez, junto al store. Carga ahora y guarda después de cada cambio. [Todas las formas de guardar](./state-persistence#which-one)

### `validate` dice que no a los datos guardados. ¿Qué pasa con ellos y con mis valores iniciales? {#validate-says-no}

Tus valores iniciales se quedan. Los datos guardados también, hasta que tu app cambia algo. Entonces jods los copia a `<key>.backup`, y tus valores los reemplazan. Una copia que ya existe nunca se sobrescribe. Esto vale para `jods/persist/local`. [Más](./state-persistence#validate-local)

### Mis datos cambian de forma. ¿Qué pasa con los que ya están guardados? {#new-shape}

Las claves nuevas de primer nivel, y las claves nuevas en objetos guardados, reciben su valor inicial. Para otros cambios, sube `version` y convierte los datos antiguos en `migrate(old)`. Con una `version` nueva y sin `migrate`, los datos guardados se descartan. [Más](./state-persistence#lean-local-and-session-helpers)

### El almacenamiento está lleno o bloqueado: ¿error o silencio? {#storage-full}

Silencio con `jods/persist/local`. La app sigue funcionando, y el cambio se queda en la página. jods lo intenta otra vez en el siguiente cambio, pero tras recargar se pierde lo que no se guardó. Para avisar a la gente, usa el `jods/persist` completo: llama a `onError(error, "save")`. Sin `onError`, también calla. [Más](./state-persistence#error-handling)

### Dos pestañas escriben a la vez: ¿quién gana? {#two-tabs}

Con `jods/persist/local`, los dos cambios se quedan si están en claves de primer nivel distintas. En la misma clave, gana el último guardado para toda la clave: si las dos añaden algo a `items` en unos 100 ms, uno de los dos se pierde. Si una pestaña ya guardó antes de que la otra cambie algo, los dos se quedan. El `jods/persist` completo no mezcla: ahí gana el último guardado en todo. [Más](./state-persistence#which-one)

### Otra pestaña cambia algo mientras escribo en un formulario: ¿se pierde mi texto? {#typing-and-tabs}

No, si pones el valor inicial con `value=` y lees el campo al enviar. Entonces tu texto se queda, también cuando la otra pestaña cambia, mueve o borra otros elementos, o cambia el mismo. Pon un `key` a cada fila. Si se borra el propio elemento, su fila desaparece con tu texto. Con `.value=`, el texto puede reemplazarse en cada render. [Más](./guides/web-components#form-fields)

### ¿Cómo guardo solo algunos campos, o dejo fuera los secretos? {#save-some}

`persist(settings, "app-settings", { exclude: ["token"] })`, o `include`. No guardes nunca contraseñas ni tokens: cualquier script de la página puede leerlos. [Claves anidadas](./state-persistence#selective-persistence)

### ¿Cómo guardo muchos datos, o en mi servidor? {#save-elsewhere}

Para muchos datos, `await persist(notes, "notes")` de [`jods/persist/indexeddb`](./state-persistence#lean-indexeddb-helper). Para un servidor, el `jods/persist` completo con un [adaptador](./storage-adapters#web-api-storage-adapter).

### ¿Cómo borro los datos guardados, por ejemplo al cerrar sesión? {#delete-saved}

Llama primero a la función que devolvió `persist()`, y después a `clearPersisted(localStorage, "app-settings")` de `jods/persist`. En el otro orden, un cambio pendiente se vuelve a guardar. [Más](./state-persistence#helper-functions)

## Datos en vivo {#live}

### ¿Cómo comparto un store entre personas, dispositivos o pestañas? {#share}

`sync(socket, board)` de `jods/sync` envía los cambios y aplica los que llegan. Si solo deben seguirse las pestañas de un navegador, basta con `jods/persist/local`. **No uses los dos en un mismo store:** con dos pestañas abiertas, el último cambio se puede perder. Junto con `jods/sync`, guarda con el `jods/persist` completo. [Más](./sync/framework-integration)

### ¿Qué pueden ver y cambiar otros, y qué pasa si dos personas cambian lo mismo? {#sync-rules}

Escribe lo que se comparte: `allowKeys: ["tasks"]`. Revisa lo que llega con `validateSchema`, y revísalo también en tu servidor. Si dos personas cambian el mismo valor o la misma lista en el mismo momento, **pueden acabar con datos distintos.** Da a cada persona su propia clave, o guarda los elementos por id en un objeto. [Más](./sync/api-reference#guarantees)

### ¿Qué pasa cuando se corta la conexión? {#connection-drops}

Los cambios esperan, y se envían cuando el socket se abre de nuevo. Un `WebSocket` del navegador no se vuelve a abrir solo, así que usa uno que lo haga. Lo que otros enviaron mientras tanto no vuelve a llegar, así que carga el estado actual después de un corte. [Más](./sync/api-reference#guarantees)

### ¿Cómo uso algo distinto de WebSockets? {#other-transports}

Server-Sent Events con `fetch`, Socket.io, workers e iframes funcionan. [Ejemplos](./sync/api-reference#transports)

### ¿Cómo muestro una respuesta de IA mientras llega, y dejo que la gente la pare? {#streaming}

`stream()` de `jods/stream` pone cada parte en el store. Un botón Parar debe llamar a la función que devolvió y también abortar el `fetch`. [Ejemplo](./streaming)

### Los datos en vivo llegan demasiado rápido. ¿Qué hago? {#too-fast}

`throttleMs: 200` en `stream()` reúne lo que llega y lo aplica junto. No se pierde nada. [Más](./streaming)

## Idiomas, Remix y React Router {#more}

### ¿Cómo traduzco mi app? {#translate}

`jods/i18n`: guarda el idioma y los textos en un store, y llama a `t("hello")` al renderizar. También da formato a fechas, dinero y plurales. Un texto que falta viene del idioma `fallback`, o muestra su clave. [Más](./i18n)

### ¿Cómo uso jods con loaders y actions? {#loaders}

`defineStore()` de `jods/react-router` o `jods/remix` contiene los valores iniciales, el loader y los manejadores de formularios. [React Router](./react-router/index.md), [Remix](./remix/index.md). Sin loaders, basta con `jods/react`.

### ¿Cómo separo los datos de distintos usuarios en el servidor? {#users-apart}

Un store en un módulo del servidor lo comparten todos los visitantes. Usa `defineStore()`, que crea uno nuevo para cada petición, y guarda en una base de datos. Todo lo que hay en ese store va al navegador, así que deja fuera los secretos. [Más](./guides/framework-integrations#on-a-server)

### ¿Por qué el store está vacío en el navegador tras renderizar en el servidor? {#empty-after-ssr}

El navegador tiene su propia copia. Llénala con `rehydrateClient()`, una vez antes de que empiece la página y otra después de cada formulario. [React Router](./react-router/index.md#hydration), [Remix](./remix/index.md#hydration)

### ¿Cómo trato los errores de formulario y los estados pendientes con Remix? {#remix-forms}

Devuelve los errores desde el manejador, y léelos en la página. [Errores](./remix/common-patterns#-form-validation), [pendiente](./remix/common-patterns#-tracking-loadingsubmission-state), [mostrar antes el resultado](./remix/common-patterns#-optimistic-ui-updates)
