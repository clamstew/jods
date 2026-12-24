import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/subscriber-bag";

/**
 * Tiny hyperscript helper (`jods/h`).
 *
 * HTML elements only. For SVG use `jods/html` or `document.createElementNS`.
 * Import from `jods/h` so unused apps pay 0 bytes on `jods` / `jods/element`.
 */

export type HChild =
  | Node
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | readonly HChild[]
  /** Live: runs again when a store value it read changes. Only inside `render()`. */
  | (() => HChild);

export type HProps = Record<string, unknown> | null;

let made = 0; // made: number of live functions made
let queue: Set<any> | undefined; // queue: live functions waiting to run again

/** Run what changed, in one go after the current event. */
function flush(): void {
  // A live function that writes may queue more. Give up if they never settle.
  for (let n = 0; queue!.size && n < 99; n++) {
    const list = [...queue!];
    queue!.clear();
    // Oldest first: an outer function may drop the ones it made.
    list.sort((a, b) => a.i - b.i).forEach((run) => run.p());
  }
  if (queue!.size) console.error("[jods/h] live functions never settle");
  queue = undefined;
}

/**
 * Run `fn` now, and again when a store value it read changes. It belongs to
 * the `render()` or live function that is running now, and ends when that one
 * runs again or its element leaves the page.
 */
function live(fn: () => void): void {
  const owner: any = getCurrentSubscriber(); // owner: tracker of render() or of an outer live function
  if (!owner?._j) // _j: jods store tracker
    throw new TypeError("jods/h: () => value only works in render()");
  let on = true;
  const run: any = () => { // run: tracker, called by the stores
    if (!queue) queueMicrotask(flush);
    (queue ||= new Set()).add(run);
  };
  const forget = () => {
    for (const set of run._fx || []) set.delete(run); // _fx: subscription sets
    run._fx = 0;
  };
  const paint = () => {
    if (!on) return;
    forget();
    const prev = getCurrentSubscriber();
    setCurrentSubscriber(run);
    try {
      fn();
    } catch (e) {
      console.error(e);
    } finally {
      setCurrentSubscriber(prev);
    }
  };
  // An owner takes itself out of each set in its `_fx` when it runs again or
  // is removed. When the last one leaves this set, the live function ends.
  const owners = new Set([owner]);
  owners.delete = (x) => {
    Set.prototype.delete.call(owners, x);
    if (!owners.size) {
      on = false;
      forget();
    }
    return true;
  };
  (owner._fx ||= new Set()).add(owners);
  run._j = 1;
  run.i = made++; // i: age
  (run.p = paint)(); // p: paint
}

const isText = (v: unknown) => /^[ns]|^big/.test(typeof v);
const text = (v: unknown) => document.createTextNode(String(v));

/** Add the nodes of child `c` to `out`. */
function collect(c: any, out: Node[]): void {
  if (c == null || c === true || c === false) return;
  if (Array.isArray(c)) c.forEach((x) => collect(x, out));
  else if (typeof c == "function") liveChild(c, out);
  else out.push(c.nodeType ? c : text(c));
}

/** A live child sits between two empty text nodes, and only that part changes. */
function liveChild(fn: () => unknown, out: Node[]): void {
  const start = text("");
  const end = text("");
  let own: Text | undefined; // own: the text node made for the last value
  out.push(start);
  live(() => {
    const v = fn();
    if (own && isText(v)) {
      own.data = String(v);
      return;
    }
    const next: Node[] = [];
    collect(v, next);
    own = isText(v) ? (next[0] as Text) : undefined;
    const parent = end.parentNode;
    if (!parent) {
      out.push(...next); // first run
      return;
    }
    const keep = new Set(next);
    let at: Node = start.nextSibling!; // at: where the next node goes
    for (let n = at; n != end; n = at) {
      at = n.nextSibling!;
      if (!keep.has(n)) parent.removeChild(n);
    }
    at = start.nextSibling!;
    for (const n of next) {
      if (n == at) at = at.nextSibling!;
      else parent.insertBefore(n, at);
    }
  });
  out.push(end);
}

/**
 * Create an HTML element.
 *
 * `h(tag, props?, ...children)`: pass `null` for props when you only have children.
 * Known HTML tags and custom elements declared on `HTMLElementTagNameMap` infer
 * their element type. Other string tags return `HTMLElement`.
 *
 * Props:
 * - `on*` with a function → `addEventListener(name.slice(2), fn)`
 * - `.prop` → DOM property, applied after children (`<select .value>` works)
 * - otherwise HTML attributes (`false` / `null` / `undefined` remove; `true` sets `""`)
 *
 * Children: skip `null` / `undefined` / `false` / `true`; flatten arrays; append
 * `Node`s; stringify other primitives as text.
 *
 * Inside `render()`, a function is live. `() => counter.count` as a child, an
 * attribute, or a `.prop` that holds text, a number or a boolean runs again when
 * the store changes, and only that part of the page changes. Other `.prop`
 * functions are passed on as callbacks.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: HProps,
  ...children: HChild[]
): HTMLElementTagNameMap[K];
export function h(
  tag: string,
  props?: HProps,
  ...children: HChild[]
): HTMLElement;
export function h(
  tag: string,
  props?: HProps,
  ...children: HChild[]
): HTMLElement {
  const el: any = document.createElement(tag);
  const setAll = (dot: boolean) => {
    for (const k of Object.keys(props || {})) {
      if ((k[0] == ".") != dot) continue;
      const name = k.slice(1);
      const set = (v: unknown) => {
        if (dot) {
          if (el[name] !== v) el[name] = v;
        } else if (v == null || v === false) el.removeAttribute(k);
        else el.setAttribute(k, v === true ? "" : String(v));
      };
      const v: any = props![k];
      if (typeof v != "function") set(v);
      else if (!dot && k.startsWith("on")) el.addEventListener(k.slice(2), v);
      // A function is live where the property holds a plain value, like `.value`.
      else if (dot && !/^[bns]/.test(typeof el[name])) el[name] = v;
      else live(() => set(v()));
    }
  };
  setAll(false);
  const nodes: Node[] = [];
  collect(children, nodes);
  for (const node of nodes) el.appendChild(node);
  setAll(true);
  return el;
}
