/**
 * Tiny reactive cell for history navigation (canUndo / canRedo / currentIndex).
 * Replaces createStore({ n: 0 }) so standalone jods/history can tree-shake the
 * Node/Proxy store factory out of the engine bundle.
 *
 * Speaks the engine Source protocol: readers push onto G.cur.l, and bump()
 * notifies through deliver() (same path as a store write).
 */
import { deliver, G } from "../core/store/engine";
import type { Source, StoreSource } from "../core/store/engine";

export type Pulse = Source & { n: number };

/** pulse: one-field reactive cell (track while reading; bump after history-only change). */
export function pulse(): Pulse {
  const cell: Pulse = { w: new Set(), n: 0, t: 0, v: () => cell.n };
  return cell;
}

/** Note this cell on the current reader (computed, onUpdate, or render). */
export function track(cell: Pulse): void {
  const w = G.cur;
  if (w?.l) w.l.push(cell, 0, cell.n);
}

/** Wake everyone who tracked this cell. */
export function bump(cell: Pulse): void {
  cell.n++;
  cell.t = ++G.gen;
  // deliver() only needs dirty + f — reuse the engine notify path without a real store.
  G.dirty.set(cell as StoreSource, new Map([[cell, new Set([undefined])]]));
  deliver(cell as StoreSource);
}
