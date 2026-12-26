/**
 * One reactive cell for history navigation.
 * Replaces createStore({ n: 0 }) + computed() so standalone jods/history
 * does not pull the store factory or the computed factory.
 *
 * Keys: 0 canUndo, 1 canRedo, 2 currentIndex, 3 entry count.
 * changed() peeks v(key), so a canUndo-only reader does not re-run when
 * only the index moved and canUndo stayed true.
 */
import { deliver, G } from "../core/store/engine";
import type { Source, StoreSource } from "../core/store/engine";

export type Pulse = Source & {
  n: number;
  u: () => boolean; // u: canUndo
  r: () => boolean; // r: canRedo
  i: () => number; // i: currentIndex
  c: () => number; // c: entry count
};

/** pulse: cell whose v(key) is the live navigation value. */
export function pulse(read: {
  u: () => boolean;
  r: () => boolean;
  i: () => number;
  c: () => number;
}): Pulse {
  const cell = {
    w: new Set(),
    n: 0,
    t: 0,
    ...read,
    v: (k: number) => [cell.u, cell.r, cell.i, cell.c][k](),
  } as Pulse;
  return cell;
}

/** Wake readers. changed() keeps those whose peeked value is the same.
 * `later` holds whole-store subscribers that still have to run for this write:
 * they hear history then, after `open` ends. */
export function bump(cell: Pulse, later?: Set<any>): void {
  cell.t = ++G.gen;
  // deliver() re-runs a subscriber when dirty keys are set, even if the
  // peeked value is the same (4.6 batch rule). A same-store reader already
  // ran for this write, so mark at ahead of G.gen for this notify only.
  const saved: any[] = [];
  const held: any[] = [];
  for (const w of cell.w) {
    if (w.fn) continue;
    if (later?.has(w)) {
      if (!w.b) {
        held.push(w);
        w.b = 1;
      }
    } else {
      saved.push(w, w.at);
      w.at = 1e15;
    }
  }
  G.dirty.set(cell as unknown as StoreSource, new Map([[cell, new Set([undefined])]]));
  try {
    deliver(cell as unknown as StoreSource);
  } finally {
    for (const w of held) w.b = 0;
    // run() writes w.at = G.gen. Restore only readers that did not run.
    for (let i = 0; i < saved.length; i += 2) if (saved[i].at === 1e15) saved[i].at = saved[i + 1];
  }
}
