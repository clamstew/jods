/** The live navigation of a history: canUndo, canRedo, currentIndex and the count of entries, each with the number of its last change. */
import { deliver, G } from "../core/store/engine";
import type { StoreSource } from "../core/store/engine";

export function pulse(...read: (() => any)[]): StoreSource {
  const was: any[] = [], at: number[] = [];
  const cell: any = {
    w: new Set(),
    v: (k: number) => {
      const x = read[k]();
      if (was[k] !== x) {
        was[k] = x;
        at[k] = G.gen;
      }
      return at[k];
    },
  };
  return (cell.s = cell);
}
export function bump(cell: StoreSource): void {
  ++G.gen;
  deliver(cell);
}
