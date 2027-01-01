/**
 * What `each()` returns. `content()` draws it with one watcher for each row.
 */
import { arrange } from "./arrange";
import { Row } from "./row";
import { BOX, EACH, SHOWN, stopEach, type HtmlResult } from "./runtime";

export type EachKeyFn<T> = (item: T, index: number) => unknown;
export type EachRenderFn<T> = (item: T, index: number) => HtmlResult;

const first = (row: Row): any => row.i!.n[0];
const nodes = (row: Row, fn: (n: any) => void, parent?: any): void => {
  const inst = row.i;
  if (!inst) return;
  if (inst.root) {
    fn(inst.root);
    inst.root = 0;
  } else
    for (const n of inst.n) {
      if (!parent || n.parentNode === parent) fn(n);
    }
};

export class EachResult<T = any> {
  declare items: ArrayLike<T> | null | undefined; // items: the list of now
  declare keyOf: EachKeyFn<T>; // keyOf: the key of one item
  declare renderRow: EachRenderFn<T>; // renderRow: the template of one item
  declare rows: any[]; // rows: the rows on the page
  constructor(items: ArrayLike<T> | null | undefined, keyOf: EachKeyFn<T>, renderRow: EachRenderFn<T>) {
    this.items = items;
    this.keyOf = keyOf;
    this.renderRow = renderRow;
    this.rows = [];
  }
  [EACH] = 1;
  /** Stops every row watcher and takes the nodes away. */
  stop(): void {
    for (const row of this.rows) row.end();
    this.rows = [];
  }
  /**
   * Puts the rows of `next` in front of `end`. A row with the same key stays.
   * Head and tail matches move first, then the rest by key.
   */
  draw(end: Text, svg: boolean, next: EachResult<T>): void {
    const items = next.items || [];
    const len = items.length;
    const parent = end.parentNode;
    hook(end);
    if (!len) {
      this.clear(end, parent);
      (end as any)[SHOWN] = [];
      (end as any)[BOX] = this;
      return;
    }
    const old = this.rows;
    const keys: unknown[] = [];
    for (let i = 0; i < len; i++) keys[i] = next.keyOf(items[i], i);
    const used = new Set<Row>();
    const made: Row[] = Array(len);
    const reuse = (row: Row, index: number): Row => {
      used.add(row);
      const item = items[index];
      if (row.x !== item || row.n !== index || !row.w.l.length) {
        row.x = item;
        row.n = index;
        row.fn = next.renderRow;
        row.draw();
      }
      return row;
    };
    let h1 = 0, t1 = old.length - 1, h2 = 0, t2 = len - 1;
    while (h1 <= t1 && h2 <= t2) {
      if (old[h1].k === keys[h2]) {
        made[h2] = reuse(old[h1], h2);
        h1++;
        h2++;
      } else if (old[t1].k === keys[t2]) {
        made[t2] = reuse(old[t1], t2);
        t1--;
        t2--;
      } else if (old[h1].k === keys[t2]) {
        made[t2] = reuse(old[h1], t2);
        h1++;
        t2--;
      } else if (old[t1].k === keys[h2]) {
        made[h2] = reuse(old[t1], h2);
        t1--;
        h2++;
      } else break;
    }
    const byKey = new Map<unknown, Row>();
    for (let i = h1; i <= t1; i++) if (!used.has(old[i])) byKey.set(old[i].k, old[i]);
    for (let i = h2; i <= t2; i++) {
      const had = byKey.get(keys[i]);
      if (had) made[i] = reuse(had, i);
      else {
        const row = new Row(keys[i], items[i], i, next.renderRow, svg);
        row.draw();
        made[i] = row;
      }
    }
    for (let i = h1; i <= t1; i++) if (!used.has(old[i])) old[i].end();
    const where = new Map<Row, number>();
    old.forEach((row, i) => where.set(row, i));
    const places = made.map((row) => (where.has(row) ? where.get(row)! : -1));
    this.rows = made;
    this.keyOf = next.keyOf;
    this.renderRow = next.renderRow;
    this.items = next.items;
    (end as any)[SHOWN] = made.map((row) => row.i);
    (end as any)[BOX] = this;
    if (parent) arrange(parent, places, made, end, first, nodes);
  }
  /** Stop every watcher, then empty the parent when this hole owns it. */
  clear(end: Text, parent: ParentNode | null): void {
    const had = this.rows.length;
    for (const row of this.rows) row.halt();
    this.rows = [];
    if (!parent || !had) {
      if (parent) for (const n of Array.from(parent.childNodes)) if (n !== end) n.remove();
      return;
    }
    const kids = Array.from(parent.childNodes);
    const onlyRows = kids.every((n) => n === end || (n.nodeType === 3 && !(n as Text).data));
    if (onlyRows || kids.length === had + 1) {
      (parent as any).textContent = "";
      parent.appendChild(end);
    } else for (const n of kids) if (n !== end) n.remove();
  }
}

/** Stops row watchers when the host leaves the page. Waits a microtask so the first draw is already in the document. */
const hook = (end: Text): void => {
  queueMicrotask(() => {
    let el: any = end.parentNode;
    while (el && (el.nodeType !== 1 || !String(el.localName).includes("-"))) el = el.parentNode || el.host;
    if (!el || el[EACH] || typeof MutationObserver === "undefined") return;
    const parent = el.parentNode;
    if (!parent) return;
    el[EACH] = 1;
    const obs = new MutationObserver(() => {
      if (el.isConnected) return;
      stopEach(el);
      el[EACH] = 0;
      obs.disconnect();
    });
    obs.observe(parent, { childList: true });
  });
};
