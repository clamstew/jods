/**
 * One keyed row of `each()`. The watcher reads only what `renderRow` reads.
 */
import { stop, watch, type Watcher } from "../core/store/engine";
import { Inst, type HtmlResult } from "./runtime";

export class Row {
  declare k: unknown; // k: the key
  declare x: any; // x: the item
  declare n: number; // n: the index
  declare fn: (item: any, index: number) => HtmlResult; // fn: renderRow
  declare svg: boolean; // svg: the hole is in an <svg>
  declare i?: Inst; // i: the template of this row
  declare w: Watcher; // w: reads what this row shows
  constructor(k: unknown, x: any, n: number, fn: Row["fn"], svg: boolean) {
    this.k = k;
    this.x = x;
    this.n = n;
    this.fn = fn;
    this.svg = svg;
    this.w = { l: [], on: 1, f: () => this.draw() };
  }
  /** Draws this row from what `renderRow` reads now. */
  draw(): void {
    watch(this.w, () => {
      const result = this.fn(this.x, this.n);
      if (this.i) this.i.set(result.values);
      else this.i = new Inst(result, this.svg);
    });
  }
  /** Stops the watcher. The nodes can stay until the parent is emptied. */
  halt(): void {
    stop(this.w);
  }
  /** Stops the watcher and takes the nodes off the page. */
  end(): void {
    this.halt();
    const inst = this.i;
    if (!inst) return;
    this.i = undefined;
    if (inst.root) inst.root = 0;
    else for (const n of inst.n) if (n.parentNode) (n as ChildNode).remove();
  }
}
