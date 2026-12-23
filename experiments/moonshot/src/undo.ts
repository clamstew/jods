/**
 * Undo that reverses this user's own writes, one batch at a time.
 *
 * It keeps the records the core already made, so a write costs the same
 * in a store of ten rows or ten thousand. Records name the object that
 * changed, not a path, so they stay right when lists move. A step that
 * someone else has since overwritten (a sync peer, another tab) is
 * skipped, not forced.
 */
import { store, listen, as, reorder } from "./core.ts";
import type { Op } from "./core.ts";

export interface Undo {
  /** Take back the last batch of writes. False when there is nothing to take back. */
  back(): boolean;
  /** Redo what back() took back. */
  forward(): boolean;
  /** These two can be read in a template or computed; they update. */
  readonly canBack: boolean;
  readonly canForward: boolean;
  clear(): void;
  stop(): void;
}

const same = (a: unknown, b: unknown) => a === b || (a !== a && b !== b);

/** Put one write back. Returns false when it was skipped. */
export function revert(op: Op): boolean {
  const p = op.node.proxy;
  const t = op.node.raw;
  if (op.key !== undefined) {
    const now = Object.prototype.hasOwnProperty.call(t, op.key);
    if (now !== op.has || !same(t[op.key], op.after)) return false;
    if (op.had) p[op.key] = op.before;
    else delete p[op.key];
    if (!op.has) reorder(op);
    return true;
  }
  return swapIn(p, t, op.at, op.ins, op.del);
}

/** Make one write again. Returns false when it was skipped. */
export function replay(op: Op): boolean {
  const p = op.node.proxy;
  const t = op.node.raw;
  if (op.key !== undefined) {
    const now = Object.prototype.hasOwnProperty.call(t, op.key);
    if (now !== op.had || !same(t[op.key], op.before)) return false;
    if (op.has) p[op.key] = op.after;
    else delete p[op.key];
    return true;
  }
  return swapIn(p, t, op.at, op.del, op.ins);
}

/** Replace `out` (expected at `at`) with `into`. */
function swapIn(p: any, t: any[], at: number, out: unknown[], into: unknown[]): boolean {
  let exact = at + out.length <= t.length;
  for (let i = 0; exact && i < out.length; i++) exact = t[at + i] === out[i];
  if (exact) {
    p.splice(at, out.length, ...into);
    return true;
  }
  // The list has moved on. Remove what is still there, one by one, and
  // put back only what is not already present.
  let did = false;
  for (const x of out) {
    const i = t.indexOf(x);
    if (i >= 0) (p.splice(i, 1), (did = true));
  }
  const add = into.filter((x) => (x !== null && typeof x === "object" ? !t.includes(x) : true));
  if (out.length === 0 || did) {
    if (add.length) (p.splice(Math.min(at, t.length), 0, ...add), (did = true));
  }
  return did;
}

export function undo(s: object, options: { limit?: number } = {}): Undo {
  if (options === null || typeof options !== "object")
    throw new Error("[jods] undo(store, { limit }): the second argument must be an options object.");
  const limit = options.limit ?? 100;
  const past: Op[][] = [];
  const future: Op[][] = [];
  const flags = store({ canBack: false, canForward: false });
  const show = () => {
    flags.canBack = past.length > 0;
    flags.canForward = future.length > 0;
  };
  const stop = listen(s, (ops) => {
    const mine = ops.filter((o) => o.origin === undefined);
    if (mine.length === 0) return;
    past.push(mine);
    if (past.length > limit) past.shift();
    future.length = 0;
    show();
  });
  return {
    back() {
      const g = past.pop();
      if (!g) return false;
      as("undo", () => {
        for (let i = g.length - 1; i >= 0; i--) revert(g[i]);
      });
      future.push(g);
      show();
      return true;
    },
    forward() {
      const g = future.pop();
      if (!g) return false;
      as("undo", () => {
        for (const op of g) replay(op);
      });
      past.push(g);
      show();
      return true;
    },
    get canBack() {
      return flags.canBack;
    },
    get canForward() {
      return flags.canForward;
    },
    clear() {
      past.length = future.length = 0;
      show();
    },
    stop,
  };
}
