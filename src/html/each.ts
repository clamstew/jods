/**
 * Keyed rows for a hole of `jods/html`. Import `each` only where a list needs it.
 * The result carries `m`, which `content()` calls. Apps that never import `each` leave this file out.
 */
import { link, stop, watch, type Watcher } from "../core/store/engine";
import { arrange } from "./arrange";
import { Inst, type HtmlResult, type HtmlValue } from "./runtime";

/** What `each()` returns. A hole of `html` draws it. */
type EachList = {
  readonly items: ArrayLike<unknown> | null | undefined;
  m(end: Text, svg: boolean, next?: EachList): unknown;
};

type Row = { k: unknown; x: any; n: number; i?: Inst; w: Watcher; b: Box };
type Box = {
  end: Text;
  rows: Row[];
  fn: (item: any, index: number) => HtmlResult;
  svg: boolean;
  obs?: MutationObserver;
  byKey: Map<unknown, Row>;
  where: Map<Row, number>;
  used: Set<Row>;
};

const boxes = new WeakMap<Text, Box>();

const first = (row: Row): any => row.i!.n[0];
const walk = (row: Row, fn: (n: any) => void, parent?: any): void => {
  const inst = row.i;
  if (!inst) return;
  if (inst.root) {
    fn(inst.root);
    inst.root = 0;
  } else for (const n of inst.n) if (!parent || n.parentNode === parent) fn(n);
};

const paint = (row: Row): void => {
  watch(row.w, () => {
    const result = row.b.fn(row.x, row.n);
    if (row.i) row.i.set(result.values);
    else row.i = new Inst(result, row.b.svg);
  });
  row.w.on = 1;
  link(row.w);
};

const drop = (row: Row): void => {
  stop(row.w);
  const inst = row.i;
  row.i = undefined;
  if (!inst) return;
  if (inst.root) inst.root = 0;
  else for (const n of inst.n) if (n.parentNode) (n as ChildNode).remove();
};

const draw = (box: Box, next: any, svg: boolean): void => {
  box.fn = next.renderRow;
  box.svg = svg;
  const items = next.items || [];
  const len = items.length;
  const parent = box.end.parentNode;
  if (!len) {
    for (const row of box.rows) drop(row);
    box.rows = [];
    return;
  }
  const old = box.rows;
  const keys = next.keys;
  const byKey = box.byKey;
  const where = box.where;
  const used = box.used;
  byKey.clear();
  where.clear();
  used.clear();
  for (let i = 0; i < old.length; i++) {
    byKey.set(old[i].k, old[i]);
    where.set(old[i], i);
  }
  const made: Row[] = [];
  const places: number[] = [];
  for (let i = 0; i < len; i++) {
    const item = items[i];
    const key = keys[i];
    const had = byKey.get(key);
    if (had && !used.has(had)) {
      used.add(had);
      places[i] = where.get(had)!;
      if (had.x !== item) {
        had.x = item;
        had.n = i;
        paint(had);
      } else had.n = i;
      made[i] = had;
    } else {
      const row: Row = { k: key, x: item, n: i, b: box, w: { l: [], on: 1, f: () => paint(row) } };
      paint(row);
      made[i] = row;
      places[i] = -1;
    }
  }
  for (const row of old) if (!used.has(row)) drop(row);
  box.rows = made;
  if (parent) arrange(parent, places, made, box.end, first, walk);
};

const stopBox = (box: Box): void => {
  for (const row of box.rows) drop(row);
  box.rows = [];
  box.obs?.disconnect();
  (box.end as any).m = 0;
  boxes.delete(box.end);
};

const arm = (box: Box): void => {
  queueMicrotask(() => {
    const end = box.end;
    if (!end.isConnected || box.obs || typeof MutationObserver === "undefined") return;
    let host: any = end.parentNode;
    while (host && (host.nodeType !== 1 || !String(host.localName).includes("-"))) host = host.parentNode || host.host;
    const outer = (host || end.parentNode)?.parentNode;
    if (!outer) return;
    box.obs = new MutationObserver(() => {
      if (!end.isConnected) stopBox(box);
    });
    box.obs.observe(outer, { childList: true });
  });
};

const mount = (end: any, svg: boolean, next: any): number => {
  let box = boxes.get(end);
  if (!box) {
    box = { end, rows: [], fn: next.renderRow, svg, byKey: new Map(), where: new Map(), used: new Set() };
    boxes.set(end, box);
    end.m = () => stopBox(box!);
    arm(box);
  }
  draw(box, next, svg);
  return 1;
};

/** Keyed rows. */
export function each<T>(
  items: ArrayLike<T> | null | undefined,
  keyOf: (item: T, index: number) => unknown,
  renderRow: (item: T, index: number) => HtmlResult
): HtmlValue {
  const list = items || [];
  const refs = new Array(list.length);
  const keys = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    refs[i] = item;
    keys[i] = keyOf(item, i);
  }
  return { items: refs, keys, keyOf, renderRow, m: mount } as EachList;
}
