# Qué herramienta usar

> Una opción sencilla para cada tarea, y cuándo conviene una más precisa

Empieza con la opción por defecto de cada fila. Pasa a la más precisa solo cuando la última columna describa tu aplicación.

| Tarea | Por defecto | Más precisa | Cambia cuando |
| --- | --- | --- | --- |
| Mostrar una lista | `.map()` dentro de `html` | `key=${id}` en la fila | las filas se mueven, o contienen campos o componentes |
| Tabla grande | un componente | [un componente por fila](#rows) | hay más de 1.000 filas y las celdas cambian varias veces por segundo |
| Formulario | `.value=${s.x}` con `@input` | [campos con `name=`](https://jods.run/es/guides/web-components.md#form-fields), leídos al enviar | nada más necesita el borrador mientras la persona escribe |
| Valor derivado | `computed()` | recorrer [`json(store).list`](https://jods.run/es/api-reference.md) dentro | tiene 1.000 filas o más, y el resto del store cambia menos que la lista |
| Varias escrituras | escrituras normales | [`batch(store, fn)`](https://jods.run/es/batch.md) | `onUpdate` o `history` están escuchando |
| Deshacer | [`history(store, { throttleMs: 300 })`](https://jods.run/es/time-travel-debugging.md) | un store pequeño aparte para lo que se puede deshacer | el store tiene más de 1.000 objetos |
| Guardar | [`jods/persist/local`](https://jods.run/es/state-persistence.md) | [`jods/persist`](https://jods.run/es/storage-adapters.md) | guardas en un servidor, o necesitas claves anidadas u `onError` |

A partir de 1.000 es donde medimos una diferencia; no es un límite estricto. Si la aplicación va rápida, quédate con la opción por defecto.

## Cambia justo lo que quieres cambiar

Esta es la regla que conviene recordar. Un componente se vuelve a renderizar solo cuando cambia algo que leyó. Si cambias un valor, se renderizan solo quienes lo leen. Si reemplazas el objeto que lo contiene, se renderiza todo lo que lee ese objeto.

```js
// Con 500 filas en pantalla, se renderiza 1
store.votes[id]++;

// Se renderizan las 500
store.votes = { ...store.votes, [id]: store.votes[id] + 1 };
```

Con arrays, usa `push`, `splice` e `items[i].done = true` directamente. No hace falta copiar antes, como en React.

## Un componente por fila {#rows}

Con `.map()`, un cambio ejecuta otra vez el código de todas las filas y escribe solo lo que es distinto. Para la mayoría de las listas está bien. Cuando cambian filas sueltas todo el tiempo, haz de cada fila su propio componente:

```js
const app = store({ todos: [{ id: 1, title: "Bury acorns", done: false }] });

class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
      ${todo.title}
    `;
  }
}
TodoRow.define("todo-row");

class TodoList extends JodsElement {
  render() {
    return html`${app.todos.map(
      todo => html`<todo-row key=${todo.id} .todo=${todo}></todo-row>`
    )}`;
  }
}
TodoList.define("todo-list");
```

Un custom element se coloca al lado del anterior por defecto, así que añade `todo-row { display: block; }` a tu CSS.

Pásale a la fila el objeto mismo (`.todo=${todo}`). Un cambio en `todo.done` ahora solo renderiza esa fila.

- **El precio:** con 1.000 filas, el primer render tarda cerca de un tercio más. Mira los [Benchmarks](https://jods.run/es/benchmarks.md#page)
- **En una `<table>`** dale a la fila `display: table-row` en tu CSS, o sus celdas no quedan alineadas

## Varias escrituras en un clic ya son un solo render

```js
save() {
  form.name = "Pip";
  form.age = 4;
  form.saved = true; // el componente se renderiza una vez
}
```

`batch()` es para quienes escuchan al instante: `onUpdate`, y `history` sin `throttleMs`. Sin él, se ejecutan en cada escritura. `sync` ya agrupa las escrituras.

```js
form.subscribe(sendToServer, { skipInitialCall: true });

batch(form, () => {
  form.name = "Pip";
  form.age = 4;
}); // sendToServer se ejecuta una vez
```

`onUpdate(form, sendToServer)` se ejecutaría también una vez al principio, y enviaría una petición al cargar la página.

## Deshacer palabras, no letras sueltas {#undo}

Desde la 4.7 basta con `history(note)`: lo que alguien escribe en un campo es un solo paso, hasta una pausa de un segundo u otro cambio.

Antes de la 4.7, registra cada letra como un paso. Con `throttleMs: 300`, todo lo que ocurre en los 300 ms que siguen a la primera letra es un solo paso.

```js
const noteHistory = history(note, {
  throttleMs: 300,
});
```

Llama a `noteHistory.flush()` cuando un campo pierda el foco para terminar ahí el paso.

## No llames a `json(store)` en `render()`

`json()` devuelve una instantánea simple. El componente no se entera de los cambios posteriores dentro de ella y puede quedar desactualizado. Lee el store directamente, o pon la llamada a `json()` en un `computed()`:

```js
store.total = computed(() =>
  json(store).items.reduce((sum, item) => sum + item.price, 0)
);
```

## ¿Sigue lento?

1. Cuenta los renders: `render() { console.count("row"); … }`. Si un cambio renderiza muchos componentes, busca un objeto o array copiado.
2. Si un solo render es lento, separa la parte más activa en su propio componente.
3. Si la página es larga, muestra menos filas. Ninguna biblioteca hace baratas 10.000 filas visibles.

Consulta también: [Reactividad granular](https://jods.run/es/fine-grained-reactivity.md) para ver cómo funciona el seguimiento, y [Benchmarks](https://jods.run/es/benchmarks.md) para las mediciones.
