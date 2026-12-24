import { useSyncExternalStore } from "react";

export type Item = { id: string; name: string; packed: boolean };
type State = { items: Item[]; past: Item[][]; future: Item[][] };
const KEY = "packing-list";

function load(): Item[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item) =>
        typeof item?.id === "string" &&
        typeof item.name === "string" &&
        typeof item.packed === "boolean"
    );
  } catch {
    return [];
  }
}

let state: State = { items: load(), past: [], future: [] };
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

function save(next: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next.items));
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }
  set(next);
}

addEventListener("storage", (event) => {
  if (event.key === KEY || event.key === null) set({ ...state, items: load() });
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const useList = () => useSyncExternalStore(subscribe, () => state);

function change(items: Item[]) {
  save({ items, past: [...state.past, state.items], future: [] });
}

export function add(name: string) {
  change([...state.items, { id: crypto.randomUUID(), name, packed: false }]);
}

export function edit(id: string, values: Partial<Item>) {
  change(state.items.map((item) => (item.id === id ? { ...item, ...values } : item)));
}

export function remove(id: string) {
  change(state.items.filter((item) => item.id !== id));
}

export function move(id: string, by: 1 | -1) {
  const items = [...state.items];
  const from = items.findIndex((item) => item.id === id);
  const to = from + by;
  if (to < 0 || to >= items.length) return;
  items.splice(to, 0, ...items.splice(from, 1));
  change(items);
}

export function undo() {
  const items = state.past.at(-1);
  if (!items) return;
  save({ items, past: state.past.slice(0, -1), future: [state.items, ...state.future] });
}

export function redo() {
  const [items, ...future] = state.future;
  if (!items) return;
  save({ items, past: [...state.past, state.items], future });
}
