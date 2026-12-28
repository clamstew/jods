import { computed, store } from "jods";
import { batch } from "jods/batch";
import { history } from "jods/history";
import { persist } from "jods/persist/local";

export type Item = { id: string; name: string; packed: boolean };

const isItem = (item: any) =>
  typeof item?.id === "string" &&
  typeof item.name === "string" &&
  typeof item.packed === "boolean";

export const list = store({ items: [] as Item[] });
persist(list, "packing-list", {
  validate: (data: any) => Array.isArray(data.items) && data.items.every(isItem),
});
export const listHistory = history(list, { maxEntries: 1000 });
export const left = computed(() => list.items.filter((item) => !item.packed).length);

export function add(name: string) {
  list.items.push({ id: crypto.randomUUID(), name, packed: false });
}

export function remove(id: string) {
  list.items = list.items.filter((item) => item.id !== id);
}

export function move(id: string, by: 1 | -1) {
  const from = list.items.findIndex((item) => item.id === id);
  const to = from + by;
  if (to < 0 || to >= list.items.length) return;
  batch(list, () => {
    const [item] = list.items.splice(from, 1);
    list.items.splice(to, 0, item);
  });
}
