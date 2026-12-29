import { Element, element } from "@lume/element";
import { createSignal, For } from "solid-js";
import html from "solid-js/html";

const [items, setItems] = createSignal([]);
const [filter, setFilter] = createSignal("all");
let nextId = 1;

const remaining = () => items().filter((item) => !item.done).length;

const visible = () =>
  items().filter(
    (item) => filter() === "all" || item.done === (filter() === "done"),
  );

function add(event) {
  event.preventDefault();
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  setItems([...items(), { id: nextId++, text, done: false }]);
  input.value = "";
}

function toggle(id) {
  setItems(items().map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
}

function remove(id) {
  setItems(items().filter((i) => i.id !== id));
}

@element("todo-app")
class TodoApp extends Element {
  template = () => html`
    <form onsubmit=${add}>
      <input name="text" />
      <button>Add</button>
    </form>
    <nav>
      ${["all", "active", "done"].map(
        (name) =>
          html`<button onclick=${() => setFilter(name)}>${name}</button>`,
      )}
    </nav>
    <ul>
      <${For} each=${visible}>
        ${(item) => html`
          <li>
            <input
              type="checkbox"
              checked=${item.done}
              onchange=${() => toggle(item.id)}
            />
            <span>${item.text}</span>
            <button onclick=${() => remove(item.id)}>Remove</button>
          </li>
        `}
      </>
    </ul>
    <p>${remaining} left</p>
  `;
}

@element("todo-count")
class TodoCount extends Element {
  template = () => html`<span>${remaining} left</span>`;
}
