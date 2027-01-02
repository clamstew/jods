/** Values that are made when somebody asks, each with the number of its last change. Who changes what they are made from has to count G.gen up. */
import { G } from "../core/store/engine";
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
    is: (k: number) => was[k],
  };
  return (cell.s = cell);
}
