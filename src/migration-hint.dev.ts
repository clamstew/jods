/**
 * Development only: warn once when a subscriber runs for a change that jods 6.0
 * will no longer deliver. The development and production entries share one core,
 * so this watches that core from here and leaves the production bundle as it is.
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
  structural: () => boolean;
  mutation?: boolean;
  cancelled?: boolean;
};

type State = {
  reads: Read[];
  current: Read[];
  started: boolean;
  seq: number;
};

const MUTATORS = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];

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

/** Subscribers belonging to jods itself (history, and similar). */
function fromJods(fn: () => void): boolean {
  try {
    const text = Function.prototype.toString.call(fn);
    // history(s): reads every root key, then commit(); also getState + untracked.
    if (text.includes("commit") && text.includes("getOwnPropertyDescriptor")) return true;
    if (text.includes("getState") && text.includes("isTimeTraveling")) return true;
  } catch {
    // Ignore functions that cannot be stringified.
  }
  try {
    const stack = new Error().stack || "";
    return /[/\\]history(?:\.|\/core)/.test(stack);
  } catch {
    return false;
  }
}

export function installMigrationHint(warn: () => void) {
  const tracked = new WeakMap<object, State>();
  const patched = new Set<any>();
  const restore: (() => void)[] = [];
  let writes: Write[] = [];
  let seq = 0;
  let dropped = 0;
  let active = true;

  const disable = () => {
    active = false;
    for (const undo of restore) undo();
    restore.length = 0;
    writes = [];
  };

  const record = (n: any, k: any, v: any, type: Read["type"]) => {
    const state = G.cur && tracked.get(G.cur);
    if (!state || !active) return;
    const list = state.current;
    const last = list[list.length - 1];
    if (last && last.n === n && last.k === k && last.type === type) return;
    list.push({ n, k, v, type });
  };

  const writing = <T>(n: any, k: any, structural: () => boolean, mutation: boolean, call: () => T): T => {
    if (!active) return call();
    const before = G.gen;
    const write: Write = { n, k, seq: ++seq, structural, mutation };
    writes.push(write);
    if (writes.length > 1000) {
      const remove = writes.length - 1000;
      dropped = writes[remove - 1].seq;
      writes = writes.slice(remove);
    }
    try {
      return call();
    } finally {
      if (G.gen === before) write.cancelled = true;
    }
  };

  const mutatorOf = (n: any, result: (...args: any[]) => any) => (...args: any[]) =>
    writing(n, undefined, () => true, true, () => result(...args));

  const patch = (s: StoreSource) => {
    const proto = Object.getPrototypeOf(s.x);
    if (patched.has(proto) || !active) return;
    patched.add(proto);

    const { get, set, deleteProperty, ownKeys, has, getOwnPropertyDescriptor } = proto;
    const nodeSymbol = Symbol.for("jods.n");

    const wrap = (name: string, original: any, replacement: any) => {
      proto[name] = replacement;
      restore.push(() => {
        if (proto[name] === replacement) proto[name] = original;
      });
    };

    wrap("get", get, function (this: any, o: any, k: any, me: any) {
      const result = get.call(this, o, k, me);
      if (k === nodeSymbol || typeof k === "symbol") return result;
      if (typeof result === "function") {
        if (Array.isArray(o) && MUTATORS.includes(k)) {
          return mutatorOf(this, result);
        }
        return result;
      }
      if (G.cur && tracked.has(G.cur)) record(this, k, result, "prop");
      return result;
    });
    wrap("ownKeys", ownKeys, function (this: any, o: any) {
      record(this, undefined, undefined, "keys");
      return ownKeys.call(this, o);
    });
    wrap("has", has, function (this: any, o: any, k: any) {
      record(this, undefined, undefined, "keys");
      return has.call(this, o, k);
    });
    wrap("getOwnPropertyDescriptor", getOwnPropertyDescriptor, function (this: any, o: any, k: any) {
      record(this, undefined, undefined, "keys");
      return getOwnPropertyDescriptor.call(this, o, k);
    });
    wrap("set", set, function (this: any, o: any, k: any, v: any) {
      const had = !!descriptor(o, k);
      const size = o.length;
      return writing(
        this,
        k,
        () => !had || (Array.isArray(o) && o.length !== size),
        false,
        () => set.call(this, o, k, v)
      );
    });
    wrap("deleteProperty", deleteProperty, function (this: any, o: any, k: any) {
      return writing(this, k, () => true, false, () => deleteProperty.call(this, o, k));
    });
  };

  const symbolType = (n: any, k: any): Read["type"] => {
    const keys = {}, moved = {}, all = {};
    const fake = { k: keys, u: moved, t: all, o: Object.create(null), x: null };
    const v = Object.getPrototypeOf(n).v.call(fake, k);
    return v === keys ? "keys" : v === moved ? "moved" : "all";
  };

  const isNode = (n: any): boolean => !!n && typeof n === "object" && !!n.o && !!n.x && !!n.s;
  const isComputed = (n: any): boolean => typeof n === "function" && !!n.fn;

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
          reads.push({
            n: from,
            k,
            v,
            type: typeof k === "symbol" ? symbolType(from, k) : "prop",
          });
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
    if (r.type === "keys") return write.structural();
    if (write.mutation) return changedValue(r);
    if (r.k === write.k) return true;
    return Array.isArray(write.n.o) && r.k === "length" && changedValue(r);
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
    const recent = writes.filter((write) => write.seq > state.seq && !write.cancelled);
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
    if (!active || !s || fromJods(fn)) return fn;
    patch(s);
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
