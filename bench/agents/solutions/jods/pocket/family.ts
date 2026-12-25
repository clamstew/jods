import { store } from "jods";
import { persist } from "jods/persist/local";

/** Cents, below 0 when the money was spent. */
export type Entry = { id: string; what: string; amount: number };
/** The newest entry is the first. */
export type Child = { id: string; name: string; entries: Entry[] };

export const family = store({ children: [] as Child[], tookOver: false });
persist(family, "pocket-money-by-id", { validate: (data: any) => Array.isArray(data?.children) });

const id = () => Math.random().toString(36).slice(2, 10);

// The old page keeps { "Mia": [["Ice cream", "-2.50"]] }, with the newest entry at the end.
if (!family.tookOver) {
  try {
    const old: Record<string, [string, string][]> = JSON.parse(localStorage.getItem("pocket-money") ?? "{}");
    family.children = Object.entries(old).map(([name, entries]) => ({
      id: id(),
      name,
      entries: entries
        .map(([what, amount]) => ({ id: id(), what, amount: Math.round(Number(amount) * 100) }))
        .reverse(),
    }));
  } catch {
    // It is damaged. The new page starts empty.
  }
  family.tookOver = true;
}

export const balance = (child: Child) => child.entries.reduce((sum, { amount }) => sum + amount, 0);
export const together = () => family.children.reduce((sum, child) => sum + balance(child), 0);

export function addChild(name: string) {
  if (!name || family.children.some((child) => child.name === name)) return false;
  family.children.push({ id: id(), name, entries: [] });
  return true;
}
export function saveEntry(child: Child, entry: Entry | undefined, what: string, amount: number) {
  if (entry) Object.assign(entry, { what, amount });
  else child.entries.unshift({ id: id(), what, amount });
}
export function removeEntry(child: Child, entry: Entry) {
  child.entries = child.entries.filter(({ id }) => id !== entry.id);
}
