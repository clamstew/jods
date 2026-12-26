import { state } from "../../lib/state";

export type Item = { name: string; packed: boolean };
export const trip = state({ items: [] as Item[], bags: 1 });

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** One thing with the same name in two lines: the newer one counts. */
function tidy(name: string) {
  for (const item of trip.items) if (same(item.name, name)) item.packed = false;
}

export function add(name: string) {
  tidy(name);
  trip.items.push({ name, packed: false });
}

export function pack(item: Item) {
  item.packed = true;
}

export function rename(item: Item, name: string) {
  item.name = name;
}

export function addBag() {
  trip.bags++;
}
