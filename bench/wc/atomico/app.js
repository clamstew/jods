import { c, useState, useEffect, h } from "atomico";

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

function useShared() {
  const [, setTick] = useState(0);
  useEffect(() => state.subscribe(() => setTick((n) => n + 1)), []);
  return state;
}

function TodoApp() {
  const shared = useShared();
  return h(
    "host",
    null,
    h(
      "form",
      {
        onsubmit: (e) => {
          e.preventDefault();
          const input = e.target.querySelector("input");
          shared.add(input.value);
          input.value = "";
        },
      },
      h("input", { name: "text", placeholder: "What needs doing?" }),
      h("button", { type: "submit" }, "Add"),
    ),
    h(
      "div",
      null,
      h("button", { onclick: () => shared.setFilter("all") }, "All"),
      h("button", { onclick: () => shared.setFilter("active") }, "Active"),
      h(
        "button",
        { onclick: () => shared.setFilter("completed") },
        "Completed",
      ),
    ),
    h(
      "ul",
      null,
      shared.visible().map((t) =>
        h(
          "li",
          null,
          h(
            "label",
            null,
            h("input", {
              type: "checkbox",
              checked: t.done,
              onchange: () => shared.toggle(t.id),
            }),
            t.text,
          ),
          h("button", { onclick: () => shared.remove(t.id) }, "Remove"),
        ),
      ),
    ),
    h("p", null, `${shared.remaining()} left`),
  );
}

function TodoCount() {
  const shared = useShared();
  return h("host", null, h("span", null, `${shared.remaining()} left`));
}

customElements.define("todo-app", c(TodoApp));
customElements.define("todo-count", c(TodoCount));
