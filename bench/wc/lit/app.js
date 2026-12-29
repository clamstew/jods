import { LitElement, html } from "lit";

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

class TodoApp extends LitElement {
  static properties = {
    items: { state: true },
    filter: { state: true },
  };

  constructor() {
    super();
    this.items = state.items;
    this.filter = state.filter;
  }

  connectedCallback() {
    super.connectedCallback();
    this._unsub = state.subscribe(() => {
      this.items = state.items;
      this.filter = state.filter;
    });
  }

  disconnectedCallback() {
    this._unsub?.();
    super.disconnectedCallback();
  }

  render() {
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const input = e.target.querySelector("input");
          state.add(input.value);
          input.value = "";
        }}
      >
        <input name="text" placeholder="What needs doing?" />
        <button type="submit">Add</button>
      </form>
      <div>
        <button @click=${() => state.setFilter("all")}>All</button>
        <button @click=${() => state.setFilter("active")}>Active</button>
        <button @click=${() => state.setFilter("completed")}>Completed</button>
      </div>
      <ul>
        ${state.visible().map(
          (t) => html`
            <li>
              <label>
                <input
                  type="checkbox"
                  .checked=${t.done}
                  @change=${() => state.toggle(t.id)}
                />
                ${t.text}
              </label>
              <button @click=${() => state.remove(t.id)}>Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${state.remaining()} left</p>
    `;
  }
}

class TodoCount extends LitElement {
  static properties = {
    left: { state: true },
  };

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

  render() {
    return html`<span>${this.left} left</span>`;
  }
}

customElements.define("todo-app", TodoApp);
customElements.define("todo-count", TodoCount);
