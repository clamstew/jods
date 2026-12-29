import { WebComponent, html } from "web-component-base";

const todos = { items: [], filter: "all", nextId: 1 };
const changes = new EventTarget();

function update(patch) {
  Object.assign(todos, patch);
  changes.dispatchEvent(new Event("change"));
}

const remaining = () => todos.items.filter((item) => !item.done).length;

const visible = () =>
  todos.items.filter(
    (item) => todos.filter === "all" || item.done === (todos.filter === "done"),
  );

function add(event) {
  event.preventDefault();
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  update({
    items: [...todos.items, { id: todos.nextId++, text, done: false }],
  });
  input.value = "";
}

function toggle(event, id) {
  // Rows have no keys, so undo the tick before the list is patched.
  event.target.checked = !event.target.checked;
  update({
    items: todos.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)),
  });
}

function remove(id) {
  update({ items: todos.items.filter((i) => i.id !== id) });
}

class SharedElement extends WebComponent {
  refresh = () => this.render();

  onInit() {
    changes.addEventListener("change", this.refresh);
  }

  onDestroy() {
    changes.removeEventListener("change", this.refresh);
  }
}

class TodoApp extends SharedElement {
  get template() {
    return html`
      <form onSubmit=${add}>
        <input name="text" />
        <button>Add</button>
      </form>
      <nav>
        ${["all", "active", "done"].map(
          (filter) => html`
            <button onClick=${() => update({ filter })}>${filter}</button>
          `,
        )}
      </nav>
      <ul>
        ${visible().map(
          (item) => html`
            <li>
              <input
                type="checkbox"
                checked=${item.done}
                onChange=${(event) => toggle(event, item.id)}
              />
              <span>${item.text}</span>
              <button onClick=${() => remove(item.id)}>Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${remaining()} left</p>
    `;
  }
}

class TodoCount extends SharedElement {
  get template() {
    return html`<span>${remaining()} left</span>`;
  }
}

customElements.define("todo-app", TodoApp);
customElements.define("todo-count", TodoCount);
