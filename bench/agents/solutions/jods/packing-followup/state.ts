import { computed, store } from "jods";
import { batch } from "jods/batch";
import { history } from "jods/history";
import { persist } from "jods/persist";

export type Item = { id: string; name: string; packed: boolean };

const isItem = (item: any) =>
  typeof item?.id === "string" &&
  typeof item.name === "string" &&
  typeof item.packed === "boolean";

export const list = store({ items: [] as Item[] });
export const page = store({ onlyLeft: false, saveFailed: false });

const KEY = "packing-list";
const isList = (data: any) => Array.isArray(data?.items) && data.items.every(isItem);

const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  removeItem: (key: string) => localStorage.removeItem(key),
  setItem(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
      page.saveFailed = false;
    } catch {
      page.saveFailed = true;
    }
  },
};
persist(storage, list, { key: KEY, validate: isList });

// Changes from another tab.
addEventListener("storage", (event) => {
  if (event.key !== KEY || !event.newValue) return;
  const data = JSON.parse(event.newValue);
  if (isList(data)) list.items = data.items;
});

export const listHistory = history(list, { maxEntries: 1000 });
export const left = computed(() => list.items.filter((item) => !item.packed).length);

export function add(name: string) {
  list.items.push({ id: crypto.randomUUID(), name, packed: false });
}

export function remove(id: string) {
  list.items = list.items.filter((item) => item.id !== id);
}

export const visible = () =>
  page.onlyLeft ? list.items.filter((item) => !item.packed) : list.items;

export function removePacked() {
  if (left() < list.items.length) list.items = list.items.filter((item) => !item.packed);
}

/** Moves a thing past the next one that is visible. */
export function move(id: string, by: 1 | -1) {
  const shown = visible();
  const other = shown[shown.findIndex((item) => item.id === id) + by];
  if (!other) return;
  const from = list.items.findIndex((item) => item.id === id);
  const to = list.items.findIndex((item) => item.id === other.id);
  batch(list, () => {
    const [item] = list.items.splice(from, 1);
    list.items.splice(to, 0, item);
  });
}
