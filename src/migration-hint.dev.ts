/**
 * Development only: warn once when a subscriber runs for a change that jods 6.0
 * will no longer deliver. The development and production entries share one core,
 * which calls `G.d` only after this module registers it.
 */
import { bare, G, isPlain, type StoreSource } from "./core/store/engine";

type Read = {
  n: any;
  k: any;
  v: any;
  type: "prop" | "keys" | "all" | "moved";
};

type Write = {
  n: any;
  k: any;
  seq: number;
  structural: boolean;
  mutation: boolean;
};

type State = {
  reads: Read[];
  current: Read[];
  started: boolean;
  seq: number;
};

const descriptor = (o: any, k: any): PropertyDescriptor | undefined =>
  Object.getOwnPropertyDescriptor(o, k);

const objectOf = (v: any): any => {
  if (typeof v !== "object" || !v) return undefined;
  const o = bare(v);
  return typeof o === "object" && o && isPlain(o) ? o : undefined;
};

function contains(root: any, target: any): boolean {
  if (root === target) return true;
  const seen = new Set<any>();
  const todo = [root];
  while (todo.length) {
    const o = todo.pop();
    if (!o || typeof o !== "object" || seen.has(o)) continue;
    seen.add(o);
    if (o === target) return true;
    if (!isPlain(o)) continue;
    for (const k of Object.keys(o)) {
      const v = descriptor(o, k)?.value;
      if (v && typeof v === "object") todo.push(bare(v));
    }
  }
  return false;
}

const isNode = (n: any): boolean => !!n && typeof n === "object" && !!n.o && !!n.x && !!n.s;
const isComputed = (n: any): boolean => typeof n === "function" && !!n.fn;

const symbolType = (n: any, k: any): Read["type"] => {
  if (typeof k !== "symbol") return "prop";
  const keys = {}, moved = {}, all = {};
  const fake = { k: keys, u: moved, t: all, o: Object.create(null), x: null };
  const v = Object.getPrototypeOf(n).v.call(fake, k);
  return v === keys ? "keys" : v === moved ? "moved" : "all";
};

export function installMigrationHint(warn: () => void) {
  const tracked = new WeakMap<object, State>();
  const internal = new WeakSet<object>();
  const counters = new WeakMap<object, { k: number; u: number }>();
  let writes: Write[] = [];
  let seq = 0;
  let dropped = 0;
  let active = true;

  const disable = () => {
    active = false;
    if (G.d === hook) G.d = undefined;
    writes = [];
  };

  const remember = (n: any) => {
    if (!counters.has(n)) counters.set(n, { k: n.k, u: n.u });
  };

  const makeRead = (n: any, k: any, v: any): Read => {
    remember(n);
    return { n, k, v, type: symbolType(n, k) };
  };

  function hook(n: any, k?: any, v?: any): void {
    if (!active) return;
    try {
      if (typeof n === "function") {
        internal.add(n); // a subscriber of jods itself
      } else if (arguments.length === 2) {
        const before = counters.get(n);
        const structural = before ? before.k !== n.k : false;
        const mutation = before ? before.u !== n.u : false;
        counters.set(n, { k: n.k, u: n.u });
        writes.push({ n, k, seq: ++seq, structural, mutation });
        if (writes.length > 1000) {
          const remove = writes.length - 1000;
          dropped = writes[remove - 1].seq;
          writes = writes.slice(remove);
        }
      } else {
        const state = G.cur && tracked.get(G.cur);
        if (!state) return;
        const list = state.current;
        const last = list[list.length - 1];
        if (last && last.n === n && last.k === k) return;
        list.push(makeRead(n, k, v));
      }
    } catch {
      // A hint must not change what the store does.
    }
  }
  G.d = hook;

  /** Reads of the subscriber and of the computed values it read. */
  const collect = (log: any[], direct: Read[]): Read[] => {
    const reads = direct.slice();
    const seen = new Set<any>();
    const visit = (l: any[]) => {
      for (let i = 0; i < l.length; i += 3) {
        const from = l[i], k = l[i + 1], v = l[i + 2];
        if (!from) continue;
        if (isComputed(from)) {
          if (!seen.has(from)) {
            seen.add(from);
            visit(from.l || []);
          }
        } else if (isNode(from)) {
          reads.push(makeRead(from, k, v));
        }
      }
    };
    visit(log);
    return reads;
  };

  const changedValue = (r: Read): boolean => {
    const d = descriptor(r.n.o, r.k);
    if (d && !("value" in d)) return false;
    const now = d?.value;
    const was = r.v;
    if (Object.is(now, was)) return false;
    if (now && was && typeof now === "object" && typeof was === "object" && bare(now) === bare(was))
      return false;
    return true;
  };

  const covers = (r: Read, write: Write): boolean => {
    if (r.n !== write.n) return false;
    if (r.type === "all") return true;
    if (r.type === "moved") return false;
    if (r.type === "keys") return write.structural;
    if (write.mutation) return changedValue(r);
    if (r.k === write.k) return true;
    return (
      (write.k === undefined || (Array.isArray(write.n.o) && r.k === "length")) &&
      changedValue(r)
    );
  };

  const shallow = (reads: Read[], write: Write): boolean => {
    const target = write.n.o;
    const objects = new Set<any>();
    for (const r of reads) {
      if (r.type === "prop") {
        const o = objectOf(r.v);
        if (o) objects.add(o);
      } else if (r.n !== r.n.s.x) {
        objects.add(r.n.o);
      }
    }
    const candidates = [...objects].filter((o) => contains(o, target));
    for (const o of candidates) {
      // Look at the deepest object that the subscriber took on the way to the write.
      if (candidates.some((p) => p !== o && contains(o, p) && !contains(p, o))) continue;
      const inside = reads.some(
        (r) => r.n.o === o && (r.type === "prop" || r.type === "all")
      );
      // It read selected properties here: a write to another property is a narrower wake in 6.0.
      if (!inside) return true;
    }
    return false;
  };

  const check = (w: any, state: State) => {
    if (!active || !w.on || state.seq < dropped) return;
    const log = w.was || w.l;
    const reads = state.reads;
    if (!reads.length) return;
    for (let i = 0; i < log.length; i += 3) {
      const from = log[i];
      if (from && typeof from === "object" && from.wrap) return;
    }
    const recent = writes.filter((write) => write.seq > state.seq);
    if (!recent.length) return;

    // 6.0 still runs the subscriber when something it read was written.
    for (const write of recent)
      for (const r of reads) if (covers(r, write)) return;

    let legacy = false;
    for (let i = 0; i < log.length; i += 3) {
      const from = log[i];
      if (from && typeof from === "object" && from.in && typeof from.k === "string" && !from.o)
        legacy = true;
    }

    for (const write of recent) {
      const moved =
        write.mutation &&
        reads.some((r) => r.type === "moved" && r.n === write.n) &&
        !reads.some((r) => r.n === write.n && r.type === "prop");
      if (moved || (legacy && shallow(reads, write))) {
        disable();
        warn();
        return;
      }
    }
  };

  return (s: StoreSource, fn: () => void): (() => void) => {
    if (!active || !s || internal.has(fn)) return fn;
    const state: State = { reads: [], current: [], started: false, seq };
    const wrapped = function (this: any) {
      const w = G.cur;
      if (!active || !w) return fn.call(this);
      if (state.started) {
        try {
          check(w, state);
        } catch {
          // A hint must not change what the subscriber does.
        }
        if (!active) return fn.call(this);
      }
      state.current = [];
      tracked.set(w, state);
      let ok = false;
      try {
        const out = fn.call(this);
        ok = true;
        return out;
      } finally {
        try {
          const log = w.l || [];
          // A later run that reads nothing keeps what it read before.
          if (ok && (log.length || !state.started)) {
            state.reads = collect(log, state.current);
          }
        } catch {
          state.reads = [];
        }
        state.current = [];
        state.started = true;
        state.seq = seq;
      }
    };
    Object.defineProperty(wrapped, "length", { value: fn.length });
    return wrapped;
  };
}
