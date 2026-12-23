/**
 * Sync between peers or tabs that merges by field and names rows by id.
 *
 * Each write becomes a small message: a path, a clock and a value. The
 * newest clock wins per field, so two people editing different fields of
 * one record both keep their edit. In a list of objects that have an `id`,
 * rows are named by that id, never by position, and each row carries a
 * sort key, so inserting, removing and moving rows merge too.
 *
 * It needs a channel that delivers every message to every peer in one
 * agreed order (a BroadcastChannel, or a WebSocket to a relay server),
 * and peers that start from the same data.
 */
import { listen, as, json, raw, nodeFor, RAW, Computed } from "./core.ts";
import type { Op } from "./core.ts";

type Clock = [number, string];
type Seg = string | number;
interface Wire {
  /** Path: object keys, and row ids inside lists of rows. */
  p: Seg[];
  c: Clock;
  /** New value. Absent for a delete or a move. */
  v?: unknown;
  /** 1: delete. */
  d?: 1;
  /** Sort key of a row. */
  o?: string;
}
/** What is known about one path: when it was last set as a whole. */
interface Reg {
  c: Clock;
  k: Map<Seg, Reg> | null;
  dead?: boolean;
  /** This path holds a list of rows with ids. */
  list?: boolean;
  /** For a row: its sort key, when that was set, and the object itself. */
  o?: string;
  oc?: Clock;
  x?: object;
  /** The value, while it cannot be shown in the store (its parent is gone or not a container). */
  hold?: { v: any };
}

export interface Channel {
  postMessage?(data: any): void;
  send?(data: any): void;
  addEventListener?(type: "message" | "open", fn: (e: any) => void): void;
  removeEventListener?(type: "message" | "open", fn: (e: any) => void): void;
  readyState?: number;
}

export interface Sync {
  readonly peer: string;
  /** Messages waiting for the channel to open. */
  readonly pending: number;
  stop(): void;
}

const ZERO: Clock = [0, ""];
const gt = (a: Clock, b: Clock) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
const isObj = (x: any): x is Record<string, any> => x !== null && typeof x === "object";
const plain = (x: any): boolean => {
  if (!isObj(x) || Array.isArray(x)) return false;
  const p = Object.getPrototypeOf(x);
  return p === Object.prototype || p === null;
};

function fail(msg: string): never {
  throw new Error("[jods] " + msg);
}

/* Sort keys: strings that compare in list order, with room between any two. */
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
/** A key strictly between a and b. "" means the start (a) or the end (b). */
export function between(a: string, b: string): string {
  if (b !== "" && a >= b) b = "";
  let out = "";
  for (let i = 0; ; i++) {
    const x = i < a.length ? DIGITS.indexOf(a[i]) : 0;
    const y = b !== "" && i < b.length ? DIGITS.indexOf(b[i]) : 36;
    if (y - x > 1) return out + DIGITS[(x + y) >> 1];
    out += DIGITS[x];
    if (y - x === 1) b = "";
  }
}
/** Keys for a list set as a whole: the same on every peer, no trailing "0". */
function fixed(i: number, n: number): string {
  let w = 1;
  for (let m = 35; m < n; m *= 35) w++;
  let out = "";
  for (let k = 0; k < w; k++, i = Math.floor(i / 35)) out = DIGITS[1 + (i % 35)] + out;
  return "i" + out;
}

/** A list is merged row by row only when every item is an object with its own id. */
function keyed(arr: any[]): boolean {
  const seen = new Set<Seg>();
  for (const x of arr) {
    if (!plain(x)) return false;
    const id = x.id;
    if ((typeof id !== "string" && typeof id !== "number") || seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

/** Note the lists of rows inside a value that was just set as a whole. */
function index(value: any, reg: Reg, c: Clock): void {
  reg.k = null;
  reg.list = false;
  if (Array.isArray(value)) {
    if (!keyed(value)) return;
    reg.list = true;
    reg.k = new Map();
    for (let i = 0; i < value.length; i++) {
      const kid: Reg = { c, k: null, o: fixed(i, value.length), oc: c, x: value[i] };
      reg.k.set(value[i].id, kid);
      index(value[i], kid, c);
    }
  } else if (plain(value)) {
    for (const key of Object.keys(value)) {
      if (!isObj(value[key])) continue;
      const kid: Reg = { c, k: null };
      index(value[key], kid, c);
      if (kid.k) (reg.k || (reg.k = new Map())).set(key, kid);
    }
  }
}

function has(v: any, targets: Map<object, Set<PropertyKey> | null>): boolean {
  if (!isObj(v)) return false;
  if (targets.has(v)) return true;
  for (const k of Object.keys(v)) if (has(v[k], targets)) return true;
  return false;
}

/**
 * Keep a store in step with other peers over `channel`.
 * Either argument order works: sync(store, channel) or sync(channel, store).
 */
export function sync(
  a: object,
  b: object,
  options: { peer?: string; now?: () => number } = {}
): Sync {
  const aStore = isObj(a) && (a as any)[RAW] !== undefined;
  const s: any = aStore ? a : b;
  const ch = (aStore ? b : a) as Channel;
  if (!isObj(s) || s[RAW] === undefined || nodeFor(s)!.root !== nodeFor(s))
    fail("sync(store, channel): one argument must be a store made by store().");
  if (!isObj(ch) || (typeof ch.postMessage !== "function" && typeof ch.send !== "function"))
    fail("sync(store, channel): the channel needs postMessage() or send(), like a BroadcastChannel or a WebSocket.");
  const peer = options.peer || Math.random().toString(36).slice(2, 10);
  const now = options.now || Date.now;
  const top = raw(s);
  const root: Reg = { c: ZERO, k: null };
  index(top, root, ZERO);
  root.list = false;
  let clock = 0;
  const tick = (): Clock => [(clock = Math.max(clock + 1, now())), peer];

  const reg = (p: Seg[]): Reg => {
    let r = root;
    for (const seg of p) {
      let kid = (r.k || (r.k = new Map())).get(seg);
      if (!kid) r.k!.set(seg, (kid = { c: ZERO, k: null }));
      r = kid;
    }
    return r;
  };

  /* ---------------- local writes become messages ---------------- */

  function encode(ops: Op[]): Wire[] {
    // Which objects were written, and which of their keys (null: a list).
    const targets = new Map<object, Set<PropertyKey> | null>();
    for (const op of ops) {
      const t = op.node.raw;
      if (op.key === undefined || Array.isArray(t)) targets.set(t, null);
      else {
        let keys = targets.get(t);
        if (!keys) targets.set(t, (keys = new Set()));
        keys.add(op.key);
      }
    }
    const idEdited: object[] = [];
    for (const [t, keys] of targets) if (keys && keys.has("id")) idEdited.push(t);
    const out: Wire[] = [];
    const set = (p: Seg[], value: any, r: Reg, o?: string): void => {
      const c = tick();
      r.c = c;
      r.dead = false;
      r.hold = undefined;
      index(value, r, c);
      if (isObj(value)) r.x = value;
      const w: Wire = { p, c, v: json(value) };
      if (o !== undefined) ((r.o = o), (r.oc = c), (w.o = o));
      out.push(w);
    };
    const del = (p: Seg[], r: Reg): void => {
      const c = tick();
      r.c = c;
      r.dead = true;
      r.hold = undefined;
      r.k = null;
      out.push({ p, c, d: 1 });
    };
    // Walk the whole store to find where the written objects are now. One
    // object may be in several places; each place gets the change.
    const visit = (v: any, p: Seg[], depth: number): void => {
      if (depth > 200) fail("sync: the store contains a cycle.");
      if (Array.isArray(v)) {
        const r = reg(p);
        let dirty = targets.has(v);
        // An edited id is a remove and an insert, so the list must be looked at.
        if (!dirty && idEdited.length) dirty = idEdited.some((x) => v.includes(x));
        const rows = !dirty && r.list ? true : keyed(v);
        if (!rows || !r.list) {
          // Not a list of rows (or not known as one yet): send it whole.
          if (dirty || has(v, targets)) set(p, v, r);
          return;
        }
        if (dirty) diffRows(v, r, p);
        for (const x of v) {
          // Most rows were not written and hold no objects: skip them cheaply.
          let look = targets.has(x);
          if (!look) for (const key in x) if (isObj(x[key])) { look = true; break; }
          if (look && !(fresh.size && fresh.has(r.k!.get(x.id)!))) visit(x, [...p, x.id], depth + 1);
        }
        return;
      }
      const keys = targets.get(v);
      for (const key of Object.keys(v)) {
        const child = v[key];
        if (child instanceof Computed) continue; // every peer works it out itself
        if (keys && keys.has(key)) set([...p, key], child, reg([...p, key]));
        else if (plain(child) || Array.isArray(child)) visit(child, [...p, key], depth + 1);
      }
      if (keys) for (const key of keys) if (typeof key === "string" && !(key in v)) del([...p, key], reg([...p, key]));
    };
    const fresh = new Set<Reg>(); // rows sent whole in this pass
    const diffRows = (v: any[], r: Reg, p: Seg[]): void => {
      const kids = r.k!;
      const now = new Set<Seg>();
      const n = v.length;
      // 1. Which rows keep their sort key: the longest run already in order.
      const key = new Array<string | undefined>(n);
      for (let i = 0; i < n; i++) {
        now.add(v[i].id);
        const kid = kids.get(v[i].id);
        key[i] = kid && !kid.dead ? kid.o : undefined;
      }
      const keep = longestRising(key);
      // 2. Rows that are gone.
      for (const [id, kid] of kids) if (!kid.dead && !now.has(id)) del([...p, id], kid);
      // 3. New rows, replaced rows, moved rows.
      let lo = "";
      for (let i = 0; i < n; i++) {
        const id = v[i].id;
        let kid = kids.get(id);
        if (!kid) kids.set(id, (kid = { c: ZERO, k: null }));
        const isNew = kid.dead || kid.o === undefined;
        if (!keep[i] || isNew) {
          let j = i + 1;
          while (j < n && !keep[j]) j++;
          const o = between(lo, j < n ? key[j]! : "");
          if (isNew || kid.x !== v[i]) (set([...p, id], v[i], kid, o), fresh.add(kid));
          else {
            const c = tick();
            kid.o = o;
            kid.oc = c;
            out.push({ p: [...p, id], c, o });
          }
          key[i] = o;
        } else if (kid.x !== v[i]) (set([...p, id], v[i], kid), fresh.add(kid));
        lo = key[i]!;
      }
    };
    visit(top, [], 0);
    return out;
  }

  /* ---------------- messages become local writes ---------------- */
  //
  // The tree of Regs remembers the newest write at every path it has heard
  // of. A write is shown in the store when its parents allow it. Nothing is
  // forgotten until a parent gets a newer write as a whole; a delete is a
  // write of "nothing". That is what makes the result the same whatever
  // order concurrent messages arrive in.

  const touched = new Set<string>(); // lists whose order may need fixing
  const child = (c: any, seg: Seg): any =>
    Array.isArray(c) ? c.find((x: any) => plain(x) && x.id === seg) : plain(c) ? c[seg] : undefined;

  /** The value in the store at a path, or undefined when the path is not shown there. */
  const valueAt = (p: Seg[]): any => {
    let at: any = top;
    let r: Reg | undefined = root;
    for (const seg of p) {
      if (Array.isArray(at) ? !r || !r.list : !plain(at)) return undefined;
      at = child(at, seg);
      r = r && r.k ? r.k.get(seg) : undefined;
    }
    return at;
  };
  const holds = (at: any, r: Reg | undefined): boolean =>
    Array.isArray(at) ? !!r && r.list === true : plain(at);

  const proxyAt = (p: Seg[]): any => {
    let px = s;
    for (const seg of p) px = Array.isArray(raw(px)) ? px.find((x: any) => x.id === seg) : px[seg];
    return px;
  };

  /** Show a value at p + seg, or take it away (v undefined). */
  function put(p: Seg[], at: any, seg: Seg, v: any, remove: boolean): void {
    const px = proxyAt(p);
    if (Array.isArray(at)) {
      const i = at.findIndex((x: any) => plain(x) && x.id === seg);
      if (remove) {
        if (i >= 0) px.splice(i, 1);
        return;
      }
      if (i >= 0) px[i] = v;
      else px.push(v);
      touched.add(JSON.stringify(p));
    } else if (remove) delete px[seg];
    else px[seg] = v;
  }

  interface Kept {
    rel: Seg[];
    reg?: Reg; // a newer write, with everything known below it
    val?: any;
    o?: string; // or only a newer sort key
    oc?: Clock;
  }
  /** Find what is below a path and newer than `c`, with values as they are now. */
  function collect(kids: Map<Seg, Reg> | null, was: any, c: Clock, rel: Seg[], out: Kept[]): void {
    if (!kids) return;
    for (const [seg, kid] of kids) {
      const val = kid.hold ? kid.hold.v : isObj(was) ? child(was, seg) : undefined;
      const here = [...rel, seg];
      if (gt(kid.c, c)) out.push({ rel: here, reg: kid, val });
      else {
        if (kid.oc && gt(kid.oc, c)) out.push({ rel: here, o: kid.o, oc: kid.oc });
        collect(kid.k, kid.dead ? undefined : val, c, here, out);
      }
    }
  }

  /** Point what is known about rows at the objects that now hold them. */
  function relink(r: Reg, v: any): void {
    if (isObj(v)) r.x = v;
    if (!r.k || !isObj(v)) return;
    for (const [seg, kid] of r.k) if (!kid.dead && !kid.hold) relink(kid, child(v, seg));
  }

  /** After a path's value is in the store: show what was waiting below it. */
  function settle(r: Reg, p: Seg[]): void {
    if (!r.k) return;
    const at = valueAt(p);
    if (!holds(at, r)) return;
    for (const [seg, kid] of r.k) {
      if (kid.dead) {
        if (child(at, seg) !== undefined) put(p, at, seg, undefined, true);
        continue;
      }
      if (kid.hold) {
        put(p, at, seg, kid.hold.v, false);
        relink(kid, kid.hold.v);
        kid.hold = undefined;
      }
      settle(kid, [...p, seg]);
    }
  }

  function apply(op: Wire): void {
    const p = op.p;
    let r = root;
    for (let i = 0; i < p.length - 1; i++) {
      const kid = r.k ? r.k.get(p[i]) : undefined;
      if (kid && gt(kid.c, op.c)) return; // a parent was written as a whole later: this is history
      r = kid || reg(p.slice(0, i + 1));
    }
    const last = p[p.length - 1];
    const parent = p.slice(0, -1);
    const mine = reg(p);
    // A row's sort key is its own register: a move and an edit of the same row both count.
    if (op.o !== undefined && gt(op.c, mine.oc || ZERO)) {
      mine.o = op.o;
      mine.oc = op.c;
      touched.add(JSON.stringify(parent));
    }
    if ((op.v === undefined && !op.d) || !gt(op.c, mine.c)) return;
    const at = valueAt(parent);
    const shown = holds(at, r) && !r.dead && !r.hold;
    const was = mine.hold ? mine.hold.v : shown ? child(at, last) : undefined;
    const kept: Kept[] = [];
    collect(mine.k, mine.dead ? undefined : was, op.c, [], kept);
    mine.c = op.c;
    mine.dead = !!op.d;
    mine.hold = undefined;
    mine.k = null;
    mine.list = false;
    if (!op.d) {
      index(op.v, mine, op.c);
      if (isObj(op.v)) mine.x = op.v as object;
    }
    // Hang what was kept back under the new value.
    for (const k of kept) {
      let to = mine;
      let v: any = op.d ? undefined : op.v;
      for (let i = 0; i < k.rel.length - (k.reg ? 1 : 0); i++) {
        const seg = k.rel[i];
        v = isObj(v) ? child(v, seg) : undefined;
        let kid = (to.k || (to.k = new Map())).get(seg);
        if (!kid) to.k!.set(seg, (kid = { c: op.c, k: null, dead: v === undefined }));
        to = kid;
      }
      if (!k.reg) {
        if (!to.oc || gt(k.oc!, to.oc)) ((to.o = k.o), (to.oc = k.oc));
        touched.add(JSON.stringify([...p, ...k.rel.slice(0, -1)]));
        continue;
      }
      const seg = k.rel[k.rel.length - 1];
      const made = to.k ? to.k.get(seg) : undefined; // what index() noted for this row, if it is in the new value
      if (!(k.reg.oc && gt(k.reg.oc, op.c))) ((k.reg.o = made ? made.o : undefined), (k.reg.oc = made ? made.oc : undefined));
      // A copy: the old object may still be written to by code that holds it.
      if (!k.reg.dead && k.val !== undefined) k.reg.hold = { v: json(k.val) };
      (to.k || (to.k = new Map())).set(seg, k.reg);
    }
    if (!shown) {
      if (!op.d) mine.hold = { v: op.v };
      return;
    }
    if (op.d) {
      if (child(at, last) !== undefined) put(parent, at, last, undefined, true);
      return;
    }
    put(parent, at, last, op.v, false);
    settle(mine, p);
  }

  /** Put rows in sort-key order after remote inserts and moves. */
  function reorder(): void {
    for (const key of touched) {
      const p: Seg[] = JSON.parse(key);
      let r: Reg | undefined = root;
      for (const seg of p) r = r && r.k ? r.k.get(seg) : undefined;
      const at = valueAt(p);
      if (!r || !r.list || !r.k || !Array.isArray(at)) continue;
      const kids = r.k;
      const ko = (x: any) => kids.get(x.id)?.o ?? "";
      const cmp = (x: any, y: any) => {
        const a = ko(x), b = ko(y);
        return a < b ? -1 : a > b ? 1 : String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : typeof x.id < typeof y.id ? -1 : 1;
      };
      let sorted = true;
      for (let i = 1; sorted && i < at.length; i++) sorted = cmp(at[i - 1], at[i]) < 0;
      if (!sorted) proxyAt(p).sort((x: any, y: any) => cmp(raw(x), raw(y)));
    }
    touched.clear();
  }

  /* ---------------- wiring ---------------- */

  const queue: string[] = [];
  const post = (data: string) => (ch.postMessage ? ch.postMessage(data) : ch.send!(data));
  const drain = () => {
    while (queue.length && (ch.readyState === undefined || ch.readyState === 1)) post(queue.shift()!);
  };
  const stopListen = listen(s, (ops) => {
    const mine = ops.filter((o) => o.origin !== "sync");
    if (mine.length === 0) return;
    const out = encode(mine);
    if (out.length === 0) return;
    queue.push(JSON.stringify({ jods: 1, from: peer, ops: out }));
    drain();
  });
  const onMessage = (e: any) => {
    let m = e && e.data !== undefined ? e.data : e;
    if (typeof m === "string") {
      try {
        m = JSON.parse(m);
      } catch {
        return;
      }
    }
    if (!isObj(m) || m.jods !== 1 || m.from === peer || !Array.isArray(m.ops)) return;
    as("sync", () => {
      for (const op of m.ops as Wire[]) {
        if (op.c[0] > clock) clock = op.c[0];
        apply(op);
      }
      reorder();
    });
  };
  ch.addEventListener?.("message", onMessage);
  ch.addEventListener?.("open", drain);
  return {
    peer,
    get pending() {
      return queue.length;
    },
    stop() {
      stopListen();
      ch.removeEventListener?.("message", onMessage);
      ch.removeEventListener?.("open", drain);
    },
  };
}

/** For each position, whether the row keeps its key: the longest run of keys already rising. */
function longestRising(key: (string | undefined)[]): boolean[] {
  const n = key.length;
  const keep = new Array<boolean>(n).fill(false);
  const less = (i: number, j: number) => key[i]! < key[j]!;
  const tails: number[] = []; // tails[k]: index of the smallest end of a rising run of length k + 1
  const prev = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (key[i] === undefined) continue;
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (less(tails[mid], i)) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) keep[i] = true;
  return keep;
}
