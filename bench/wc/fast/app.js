import { FASTElement, html, observable, repeat } from "@microsoft/fast-element";

const state = {
  items: [],
  filter: "all",
  nextId: 1,
  listeners: new Set(),
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },
  notify() {
    for (const fn of this.listeners) fn();
  },
  remaining() {
    return this.items.filter((t) => !t.done).length;
  },
  visible() {
    if (this.filter === "active") {
      return this.items.filter((t) => !t.done);
    }
    if (this.filter === "completed") {
      return this.items.filter((t) => t.done);
    }
    return this.items;
  },
  add(text) {
    const value = text.trim();
    if (!value) return;
    this.items = [
      ...this.items,
      { id: this.nextId++, text: value, done: false },
    ];
    this.notify();
  },
  toggle(id) {
    this.items = this.items.map((t) =>
      t.id === id ? { ...t, done: !t.done } : t,
    );
    this.notify();
  },
  remove(id) {
    this.items = this.items.filter((t) => t.id !== id);
    this.notify();
  },
  setFilter(filter) {
    this.filter = filter;
    this.notify();
  },
};

class TodoApp extends FASTElement {
  constructor() {
    super();
    this.items = state.items;
    this.filter = state.filter;
    this.left = state.remaining();
  }

  connectedCallback() {
    super.connectedCallback();
    this._unsub = state.subscribe(() => {
      this.items = state.visible();
      this.filter = state.filter;
      this.left = state.remaining();
    });
  }

  disconnectedCallback() {
    this._unsub?.();
    super.disconnectedCallback();
  }

  add(e) {
    e.preventDefault();
    const input = e.target.querySelector("input");
    state.add(input.value);
    input.value = "";
  }
}

observable(TodoApp.prototype, "items");
observable(TodoApp.prototype, "filter");
observable(TodoApp.prototype, "left");

TodoApp.define({
  name: "todo-app",
  template: html`
    <form @submit="${(x, c) => x.add(c.event)}">
      <input name="text" placeholder="What needs doing?" />
      <button type="submit">Add</button>
    </form>
    <div>
      <button @click="${() => state.setFilter("all")}">All</button>
      <button @click="${() => state.setFilter("active")}">Active</button>
      <button @click="${() => state.setFilter("completed")}">Completed</button>
    </div>
    <ul>
      ${repeat(
        (x) => x.items,
        html`
          <li>
            <label>
              <input
                type="checkbox"
                ?checked="${(x) => x.done}"
                @change="${(x) => state.toggle(x.id)}"
              />
              ${(x) => x.text}
            </label>
            <button @click="${(x) => state.remove(x.id)}">Remove</button>
          </li>
        `,
      )}
    </ul>
    <p>${(x) => x.left} left</p>
  `,
});

class TodoCount extends FASTElement {
  constructor() {
    super();
    this.left = state.remaining();
  }

  connectedCallback() {
    super.connectedCallback();
    this._unsub = state.subscribe(() => {
      this.left = state.remaining();
    });
  }

  disconnectedCallback() {
    this._unsub?.();
    super.disconnectedCallback();
  }
}

observable(TodoCount.prototype, "left");

TodoCount.define({
  name: "todo-count",
  template: html` <span>${(x) => x.left} left</span> `,
});
