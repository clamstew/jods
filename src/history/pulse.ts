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
    v: (k: number) => (k === 0 ? cell.u() : k === 1 ? cell.r() : k === 2 ? cell.i() : cell.c()),
  } as Pulse;
  return cell;
}

/** Note one navigation value on the current reader. */
export function track(cell: Pulse, key: number): void {
  const w = G.cur;
  if (w?.l) w.l.push(cell, key, cell.v(key));
}

/** Wake readers. changed() keeps those whose peeked value is the same. */
export function bump(cell: Pulse): void {
  cell.n++;
  cell.t = ++G.gen;
  // deliver() re-runs a subscriber when dirty keys are set, even if the
  // peeked value is the same (4.6 batch rule). A same-store reader already
  // ran for this write, so mark at ahead of G.gen for this notify only.
  const saved: [any, number | undefined][] = [];
  for (const w of cell.w) {
    saved.push([w, w.at]);
    w.at = 1e15;
  }
  G.dirty.set(cell as unknown as StoreSource, new Map([[cell, new Set([undefined])]]));
  try {
    deliver(cell as unknown as StoreSource);
  } finally {
    for (const [w, at] of saved) w.at = at;
  }
}
