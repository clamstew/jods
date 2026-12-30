/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Saving on this device. For a store that others change too, use `persist()` and `sync()` of `jods/live`.
 */
import { createStore, flush, NODE, outside, top, untracked } from "../core/store/engine";
import { also, follow, text } from "./follow";

// The storage has no lock: when two tabs write at the same moment, one text replaces the other. So after the JSON come the names of
// the last texts that are in it, one of each tab. They are lines of spaces and tabs, which mean nothing in JSON. A tab that does
// not find its last name there makes its last changes again, on top of what is there now. A name is a number: 24 bits for the tab, 8 that count.
const line = (n: number) => (2 ** 32 + n).toString(2).slice(1).replace(/0/g, " ").replace(/1/g, "\t");
const names = (saved: string): string[] => saved.match(/^[ \t]{32}$/gm) || [];

/**
 * Keeps a store on this device: `persist(todos, "todos")`. What was saved is there on the next line, and from then on each
 * change is saved, as JSON under this key. Open tabs follow each other. `sessionStorage` as the third argument: only for this tab.
 *
 * What should not be saved goes into a store of its own. Returns a function that ends it. Its `open` is false while the device
 * is full or does not allow it. Subscribers and `render()` can follow that.
 */
export function persist(store: object, key: string, storage?: Storage): (() => void) & { readonly open: boolean } {
  const state = createStore({ open: true }), source = (store as any)[NODE].s, disk = () => storage || localStorage;
  const tab = Math.floor(Math.random() * 2 ** 24) * 256, isOurs = (name: string) => name.slice(0, 24) === line(tab).slice(0, 24);
  // known: what is in the storage. shown: what the store had when we looked last, and seen: its number then
  // mine: the last changes that were made here: a name, and the store before and after
  let known = "", shown: string | undefined, seen = 0, mine: [name: string, was: string, now: string][] = [], count = 0, last = false;
  const show = () => {
    shown = text(store);
    seen = top(source).t!;
  };
  const look = () => untracked(() => {
    // On a server there is nobody to keep it for. New versions of Node have a storage, and there it would be the same one for all visitors
    if (!globalThis.document) return;
    try {
      const saved = disk().getItem(key) || "", has = names(saved), was = shown, old = seen;
      if (!has[0]) mine = []; // it was emptied, or jods 6 wrote it, or somebody by hand
      show();
      // A getter can give something else each time. It is only a change if something was written
      if (was !== undefined && was !== shown && old !== seen) {
        // As long as it cannot be saved, all that is changed is one change
        if (state.open || !mine[0]) mine.push([line(tab + (count++ % 256)), was, shown!]);
        else mine[mine.length - 1][2] = shown!;
      }
      const more = mine.slice(mine.map(([name]) => has.includes(name)).lastIndexOf(true) + 1);
      if (saved !== known) {
        known = saved;
        if (saved) {
          const to = JSON.parse(saved);
          for (const [, was, now] of more) follow(to, JSON.parse(was), JSON.parse(now));
          outside(() => {
            follow(store, was && JSON.parse(shown!), to);
            show();
          }, also);
        }
      }
      // If the store answered to that, it is saved already
      if (known === saved && more[0]) {
        const next = [shown, more[more.length - 1][0], ...has.filter((name) => !isOurs(name))].slice(0, 9).join("\n");
        disk().setItem(key, next);
        known = next;
        mine = mine.slice(-9);
        state.open = true;
      }
    } catch (e) {
      // It is full, or forbidden. Then all goes on without
      if (state.open) console.error(`[jods] "${key}" cannot be saved or loaded on this device.`, e);
      state.open = false;
    }
  });
  // It runs when all that a turn of the code changes is done. First it goes behind the others, because undo has to hear of that before
  const end = () => {
    if (!(last = !last)) return look();
    const all = top(source).h!;
    all.delete(end);
    all.add(end);
  };
  // A page from the browser's cache did not hear of the others
  const news = (e: any) => {
    if (!e.persisted && ((e.key ?? key) !== key || e.storageArea !== disk())) return;
    flush();
    look();
  };
  look();
  (top(source).h ||= new Set()).add(end);
  globalThis.addEventListener?.("storage", news);
  globalThis.addEventListener?.("pageshow", news);
  return Object.defineProperty(() => {
    flush();
    look();
    top(source).h!.delete(end);
    globalThis.removeEventListener?.("storage", news);
    globalThis.removeEventListener?.("pageshow", news);
  }, "open", { get: () => state.open }) as any;
}
