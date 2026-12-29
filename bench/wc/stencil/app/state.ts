export type Todo = { id: number; text: string; done: boolean };

export const bus = {
  items: [] as Todo[],
  filter: "all" as "all" | "active" | "completed",
  nextId: 1,
  listeners: new Set<() => void>(),
  subscribe(fn: () => void) {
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
  add(text: string) {
    const value = text.trim();
    if (!value) return;
    this.items = [
      ...this.items,
      { id: this.nextId++, text: value, done: false },
    ];
    this.notify();
  },
  toggle(id: number) {
    this.items = this.items.map((t) =>
      t.id === id ? { ...t, done: !t.done } : t,
    );
    this.notify();
  },
  remove(id: number) {
    this.items = this.items.filter((t) => t.id !== id);
    this.notify();
  },
  setFilter(filter: "all" | "active" | "completed") {
    this.filter = filter;
    this.notify();
  },
};
