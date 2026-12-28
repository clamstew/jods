/** What `render()` and subscribers follow of a history: each of these is asked again when a step begins or ends. */
import { deliver, G } from "../core/store/engine";
import type { StoreSource } from "../core/store/engine";

export const pulse = (read: (() => any)[]): StoreSource => ({ w: new Set(), n: 0, t: 0, v: (k: number) => read[k]() }) as any;
export const bump = (cell: any): void => {
  cell.t = ++G.gen;
  G.dirty.set(cell, new Map([[cell, new Set([undefined])]]));
  deliver(cell);
};
