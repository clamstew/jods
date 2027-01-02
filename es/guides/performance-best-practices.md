# Qué herramienta usar

> Una opción sencilla para cada tarea, y cuándo conviene una más precisa

Empieza con la opción por defecto de cada fila. Pasa a la más precisa solo cuando la última columna describa tu aplicación.

| Tarea | Por defecto | Más precisa | Cambia cuando |
| --- | --- | --- | --- |
| Mostrar una lista | `.map()` dentro de `html` | `key=${id}` en la fila | las filas se mueven, o contienen campos o componentes |
| Tabla grande | un componente | [un componente por fila](#rows) | hay más de 1.000 filas y las celdas cambian varias veces por segundo |
| Datos en vivo | nada especial | [dibujar una vez por fotograma](#live) | cientos de mensajes por segundo cambian una lista larga |
| Formulario | `.value=${s.x}` con `@input` | [campos con `name=`](https://jods.run/es/guides/web-components.md#form-fields), leídos al enviar | nada más necesita el borrador mientras la persona escribe |
| Valor derivado | `computed()` | recorrer [`json(store).list`](https://jods.run/es/api-reference.md) dentro | tiene 1.000 filas o más, y el resto del store cambia menos que la lista |
| Varias escrituras | escrituras normales | [`flush()`](https://jods.run/es/api-reference.md#flush) después | la línea siguiente necesita la página nueva |
| Deshacer | [`history(store)`](https://jods.run/es/time-travel-debugging.md) | un store pequeño aparte para lo que se puede deshacer | el store tiene más de 1.000 objetos |
| Guardar | [`persist()`](https://jods.run/es/guides/save-and-share.md) de `jods/live` | añade `sync()` de `jods/live` | otras personas también deben tenerlo |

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

- **El precio:** dibujar 1.000 filas tarda 40 ms en lugar de 36 ms, y ocupa más memoria. Mira los [Benchmarks](https://jods.run/es/benchmarks.md#page)
- **En una `<table>`** dale a la fila `display: table-row` en tu CSS, o sus celdas no quedan alineadas

## Cientos de cambios por segundo {#live}

Un componente se dibuja después de cada mensaje. Cuando llegan más de los que una pantalla puede mostrar, haz que se dibuje una vez por fotograma:

```js
class StockTable extends JodsElement {
  update() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      super.update();
    });
  }
  render() {
    return html`${stocks.list.map(stock => html`<p key=${stock.id}>${stock.name} ${stock.price}</p>`)}`;
  }
}
```

Con 1.000 filas, y una de ellas cambiada por cada mensaje, una página aceptó 1.400 mensajes por segundo sin esto y 68.000 con esto (Chrome, jods 5.2.1). Para la mayoría de las páginas, la opción por defecto es bastante rápida.

Si los mensajes llegan por [`stream()`](https://jods.run/es/streaming.md), `throttleMs: 200` hace allí lo mismo.

## Varias escrituras en un clic ya son una sola actualización

```js
save() {
  form.name = "Pip";
  form.age = 4;
  form.saved = true; // el componente se renderiza una vez, un momento después
}
```

`onUpdate`, `history` y `sync` también se enteran una sola vez, cuando tu código termina. ¿La línea siguiente necesita la página nueva, por ejemplo para dar el foco a un campo que acaba de aparecer? Entonces llama a [`flush()`](https://jods.run/es/api-reference.md#flush) después de los cambios.

`onUpdate(form, sendToServer)` se ejecuta también una vez al principio, y enviaría una petición al cargar la página. [Sáltate esa ejecución](https://jods.run/es/upgrading.md#skip-first)

## Deshacer palabras, no letras sueltas {#undo}

Basta con `history(note)`: lo que alguien escribe en un campo es un solo paso, hasta una pausa de un segundo u otro cambio. Antes de la 4.7, cada letra es un paso.

Para valores que cambian solos, como una respuesta que llega por partes, junta los cambios de 300 ms:

```js
const chatHistory = history(chat, { throttleMs: 300 });
```

## No llames a `json(store)` en `render()`

Lo lee todo, así que el componente se renderiza tras cada cambio del store, también de claves que no muestra. Antes de la 5.0, no sigue al store y puede quedar desactualizado. Lee el store directamente, o pon la llamada a `json()` en un `computed()`. Así el componente se renderiza solo cuando cambia el resultado:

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
