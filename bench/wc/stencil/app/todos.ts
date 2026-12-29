type Todo = { id: number; text: string; done: boolean };

export const todos = { items: [] as Todo[], filter: "all", nextId: 1 };
export const changes = new EventTarget();

export function update(patch: Partial<typeof todos>) {
  Object.assign(todos, patch);
  changes.dispatchEvent(new Event("change"));
}

export const remaining = () => todos.items.filter((item) => !item.done).length;

export const visible = () =>
  todos.items.filter(
    (item) => todos.filter === "all" || item.done === (todos.filter === "done"),
  );

export function add(event: Event) {
  event.preventDefault();
  const input = (event.target as HTMLFormElement).elements["text"];
  const text = input.value.trim();
  if (!text) return;
  update({
    items: [...todos.items, { id: todos.nextId++, text, done: false }],
  });
  input.value = "";
}

export function toggle(id: number) {
  update({
    items: todos.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)),
  });
}

export function remove(id: number) {
  update({ items: todos.items.filter((i) => i.id !== id) });
}
