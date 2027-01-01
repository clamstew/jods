/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Saving on this device. For a store that others change too, use `persist()` and `sync()` of `jods/live`.
 */
import { bare, createStore, flush, NODE, outside, top, untracked } from "../core/store/engine";
import { also, follow, kind, text } from "./follow";

// The storage has no lock: when two tabs write at the same moment, one text replaces the other. So after the JSON come the names of
// the last texts that are in it, one of each tab. They are lines of spaces and tabs, which mean nothing in JSON. A tab that does
// not find its last name there makes its last changes again, on top of what is there now. A name is a number: 40 bits for the tab, 8 that count.
// Two tabs with the same number would write in turns without end. With 24 bits, that was 1 of 17 million pairs.
// Old names go, and the storage can be emptied. So only a change of the last minute can be one that another tab has replaced just now.
const most = 32;
const line = (n: number) => (2 ** 48 + n).toString(2).slice(1).replace(/0/g, " ").replace(/1/g, "\t");
const names = (saved: string): string[] => saved.match(/^[ \t]{48}$/gm) || [];

// A key of the code that is not saved is new, or somebody took it away here. For the second, the JSON has this key too, with what is gone
const GONE = "jods.gone";
const gone = (code: any, now: any): any => {
  let out: any;
  if (kind(code) * kind(now) === 1) {
    now = bare(now); // with 10,000 keys it takes a third of the time
    for (const k in code) {
      const less = !Object.hasOwn(now, k) || now[k] === undefined || gone(code[k], now[k]); // each object has "constructor" too
      if (less) (out ||= {})[k] = less;
    }
  }
  return out;
};

/**
 * Keeps a store on this device: `persist(todos, "todos")`. What was saved is there on the next line, and from then on each
 * change is saved, as JSON under this key. Open tabs follow each other. `sessionStorage` as the third argument: only for this tab.
 *
 * What should not be saved goes into a store of its own. Returns a function that ends it. Its `open` is false while the device
 * is full or does not allow it. Subscribers and `render()` can follow that.
 */
export function persist(store: object, key: string, storage?: Storage): (() => void) & { readonly open: boolean } {
  const state = createStore({ open: true }), source = (store as any)[NODE].s, disk = () => storage || localStorage;
  const tab = Math.floor(Math.random() * 2 ** 40) * 256, isOurs = (name: string) => name.slice(0, 40) === line(tab).slice(0, 40);
  // known: what is in the storage, and base: the JSON in it. shown: what the store had when we looked last, and seen: its number then
  // mine: the last changes that were made here: a name, the store before and after, and when it was saved. busy: we load
  // all: the last names that were there. What they stand for is here too, so they are in our next text, also when the storage was emptied since
  let code: any, less: any, known = "", base: string | undefined, shown: string | undefined, seen = 0, mine: [name: string, was: string, now: string, at?: number][] = [], all: string[] = [], count = 0, last = false, busy = false;
  const read = (json: string) => {
    const data = JSON.parse(json);
    less = gone(data[GONE], data); // version 6 gives this key on as it is, also when what was gone is there again
    delete data[GONE];
    return data;
  };
  const show = () => {
    shown = text(store);
    code ||= JSON.parse(shown!);
    seen = top(source).t!;
  };
  const look = () => untracked(() => {
    // On a server there is nobody to keep it for. New versions of Node have a storage, and there it would be the same one for all visitors
    if (!globalThis.document) return;
    try {
      const saved = disk().getItem(key) || "", has = names(saved), was = shown, old = seen;
      if (has[0]) all = has;
      else mine = mine.filter(([, , , at]) => !at); // it was emptied, or jods 6 wrote it, or somebody by hand. What could not be saved is only here
      show();
      // What a subscriber writes in answer to another tab is no change of ours: that tab has a subscriber too
      if (busy) return;
      // A getter can give something else each time. It is only a change if something was written
      if (was !== undefined && was !== shown && old !== seen) {
        // As long as it cannot be saved, all that is changed is one change. But not what another tab did in between: it can be old when this is made again
        const open = mine[mine.length - 1];
        if (open && !open[3] && open[2] === was) open[2] = shown!;
        else mine.push([line(tab + (count++ % 256)), was, shown!]);
      }
      mine = mine.filter(([, , , at]) => !at || at > Date.now() - 6e4);
      const more = mine.slice(mine.map(([name]) => has.includes(name)).lastIndexOf(true) + 1);
      if (saved !== known) {
        known = saved;
        let to: any;
        try {
          to = saved && read(saved);
        } catch (e) {
          console.error(`[jods] What is saved as "${key}" is no JSON. The next change replaces it.`, e);
        }
        if (kind(to)) {
          for (const [, was, now] of more) follow(to, JSON.parse(was), JSON.parse(now));
          busy = true;
          try {
            outside(() => {
              // From what was there before to what is there now. So a key that is only in the code stays
              follow(store, base ? read(base) : less, to);
              show();
            }, also);
          } finally {
            busy = false;
          }
          base = saved;
        }
      }
      // If the store answered to that, it is saved already
      if (known === saved && more[0]) {
        const less = gone(code, store);
        const next = [less ? shown!.slice(0, -1) + (shown![2] ? "," : "") + text({ [GONE]: less }).slice(1) : shown, more[more.length - 1][0], ...all.filter((name) => !isOurs(name))].slice(0, most + 1).join("\n");
        disk().setItem(key, next);
        known = next;
        base = shown;
        for (const one of more) one[3] ||= Date.now();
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
    if (e.type === "pageshow" ? !e.persisted : (e.key ?? key) !== key || (e.storageArea || disk()) !== disk()) return;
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
