/** What `render()` and subscribers follow of a history: each of these is asked again when a step begins or ends. */
import { deliver, G } from "../core/store/engine";
import type { StoreSource } from "../core/store/engine";

// w: who listens. n: unused, kept so the cell looks like a store source. t: last write. v: live value of key k.
export const pulse = (read: (() => any)[]): StoreSource => ({ w: new Set(), n: 0, t: 0, v: (k: number) => read[k]() }) as any;
const reads = (w: any, s: any) => {
  const l = w.l || [];
  for (let i = 0; i < l.length; i += 3) if (l[i] === s || l[i]?.s === s) return true;
  return false;
};
const tell = (cell: any, hold: (w: any) => any) => {
  const held: any[] = [];
  for (const w of [...cell.w]) if (hold(w)) {
    held.push(w);
    w.b = 1;
  }
  G.dirty.set(cell, new Map([[cell, new Set([undefined])]]));
  try {
    deliver(cell);
  } finally {
    for (const w of held) w.b = 0;
  }
};
/** store: readers of this store still run for the write. They hear history then. */
export const bump = (cell: any, store?: any): void => {
  cell.t = ++G.gen;
  tell(cell, (w) => store && !w.b && reads(w, store));
};
/** After the write: readers of the store that did not run, because they read other keys, still hear history. wrote: G.gen before this write. */
export const miss = (cell: any, store: any, wrote: number): void => tell(cell, (w) => w.at! > wrote || !reads(w, store));
