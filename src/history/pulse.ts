/** What `render()` and subscribers follow of a history: each of these is asked again when a step begins or ends. */
import { deliver, G } from "../core/store/engine";
import type { StoreSource } from "../core/store/engine";

// w: who listens. n: unused, kept so the cell looks like a store source. t: last write. v: live value of key k.
export const pulse = (read: (() => any)[]): StoreSource => ({ w: new Set(), n: 0, t: 0, v: (k: number) => read[k]() }) as any;
/** later: whole-store subscribers that still have to run for this write. They hear history then. */
export const bump = (cell: any, later?: Set<any>): void => {
  const gen = G.gen;
  cell.t = ++G.gen;
  const held: any[] = [];
  if (later)
    for (const w of cell.w) if ((later.has(w) || w.at === gen) && !w.b) {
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
