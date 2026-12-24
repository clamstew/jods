import { computed, signal } from "@preact/signals";

export type Item = { id: string; name: string; packed: boolean };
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

function show(next: Item[]) {
  items.value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    saveFailed.value = false;
  } catch {
    saveFailed.value = true;
  }
}

export const items = signal(load());
export const saveFailed = signal(false);
export const onlyLeft = signal(false);
export const visible = computed(() =>
  onlyLeft.value ? items.value.filter((item) => !item.packed) : items.value
);
export const past = signal<Item[][]>([]);
export const future = signal<Item[][]>([]);
export const left = computed(() => items.value.filter((item) => !item.packed).length);

addEventListener("storage", (event) => {
  if (event.key === KEY || event.key === null) items.value = load();
});

function change(next: Item[]) {
  past.value = [...past.value, items.value];
  future.value = [];
  show(next);
}

export function add(name: string) {
  change([...items.value, { id: crypto.randomUUID(), name, packed: false }]);
}

export function edit(id: string, values: Partial<Item>) {
  change(items.value.map((item) => (item.id === id ? { ...item, ...values } : item)));
}

export function remove(id: string) {
  change(items.value.filter((item) => item.id !== id));
}

export function removePacked() {
  if (left.value < items.value.length) change(items.value.filter((item) => !item.packed));
}

/** Moves a thing past the next one that is visible. */
export function move(id: string, by: 1 | -1) {
  const next = [...items.value];
  const from = next.findIndex((item) => item.id === id);
  const other = visible.value[visible.value.findIndex((item) => item.id === id) + by];
  if (!other) return;
  const to = next.indexOf(other);
  next.splice(to, 0, ...next.splice(from, 1));
  change(next);
}

export function undo() {
  const before = past.value.at(-1);
  if (!before) return;
  past.value = past.value.slice(0, -1);
  future.value = [items.value, ...future.value];
  show(before);
}

export function redo() {
  const [after, ...rest] = future.value;
  if (!after) return;
  future.value = rest;
  past.value = [...past.value, items.value];
  show(after);
}
