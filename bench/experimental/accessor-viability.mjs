// Idea under test: hand users an ordinary object whose known keys are accessors
// (fast path, inlinable, no trap), and keep a Proxy only on the prototype chain
// to catch missing-key get / set / has.  Is it *viable*, not just fast?
//
// Two shapes of the idea:
//   O: accessors are OWN properties of every instance (shared getter functions)
//   P: accessors live once on a per-shape prototype; instances own nothing
// Both put a Proxy at the end of the prototype chain.
//
// usage: node accessor-viability.mjs            (semantics matrix, plain text)
//        node --expose-gc accessor-viability.mjs mem   (creation cost + memory)
import util from "node:util";

const log = [];
const note = (what) => log.push(what);

// --- minimal runtime: values live in a hidden raw object, reads/writes are logged
const RAW = Symbol("raw");
function missProxy() {
  // The Proxy that sits at the end of the prototype chain.
  return new Proxy(Object.create(null), {
    get(_t, k, recv) {
      if (typeof k === "symbol") return undefined;
      note(`miss-get ${String(k)}`);
      return recv[RAW] ? recv[RAW][k] : undefined;
    },
    set(_t, k, v, recv) {
      note(`miss-set ${String(k)}`);
      recv[RAW][k] = v;
      defineOwn(recv, k); // upgrade to a fast own accessor
      return true;
    },
    has(_t, k) {
      note(`miss-has ${String(k)}`);
      return false;
    },
  });
}
const accessors = new Map();
function acc(k) {
  let a = accessors.get(k);
  if (!a)
    accessors.set(
      k,
      (a = {
        get() {
          note(`get ${k}`);
          return this[RAW][k];
        },
        set(v) {
          note(`set ${k}`);
          this[RAW][k] = v;
        },
        enumerable: true,
        configurable: true,
      })
    );
  return a;
}
function defineOwn(o, k) {
  Object.defineProperty(o, k, acc(k));
}
const tail = missProxy();

function makeO(raw, configurable = true) {
  const o = Object.create(tail);
  Object.defineProperty(o, RAW, { value: raw });
  for (const k of Object.keys(raw))
    Object.defineProperty(o, k, { ...acc(k), configurable });
  return o;
}
const shapes = new Map();
function makeP(raw) {
  const sig = Object.keys(raw).join(",");
  let proto = shapes.get(sig);
  if (!proto) {
    proto = Object.create(tail);
    for (const k of Object.keys(raw)) Object.defineProperty(proto, k, acc(k));
    shapes.set(sig, proto);
  }
  const o = Object.create(proto);
  Object.defineProperty(o, RAW, { value: raw });
  return o;
}

const rows = [];
function check(name, variant, expected, fn) {
  log.length = 0;
  let got, err;
  try {
    got = fn();
  } catch (e) {
    err = e;
  }
  const shown = err ? `THROWS ${err.constructor.name}: ${err.message}` : util.inspect(got, { breakLength: 200 });
  const traps = log.join("; ") || "(nothing observed)";
  rows.push({ name, variant, expected, shown, traps });
}

for (const [variant, make] of [
  ["O own accessors", (r) => makeO(r)],
  ["P proto accessors", (r) => makeP(r)],
]) {
  const mk = () => make({ x: 1, y: 2 });
  check("read known key", variant, "1, observed", () => mk().x);
  check("write known key", variant, "observed", () => { const o = mk(); o.x = 5; return o.x; });
  check("read missing key", variant, "undefined, observed", () => mk().nope);
  check("add new key (s.z = 3)", variant, "observed, then readable", () => { const o = mk(); o.z = 3; return [o.z, Object.keys(o)]; });
  check("'x' in s (known)", variant, "true, observed", () => "x" in mk());
  check("'nope' in s (missing)", variant, "false, observed", () => "nope" in mk());
  check("delete s.x", variant, "true, observed; then x absent everywhere", () => {
    const o = mk();
    const r = delete o.x;
    return { deleteReturned: r, inAfter: "x" in o, keys: Object.keys(o), rawStillHas: "x" in o[RAW] };
  });
  check("Object.keys(s)", variant, "['x','y'], observed (so effects re-run on add/delete)", () => Object.keys(mk()));
  check("for...in", variant, "x,y observed", () => { const ks = []; for (const k in mk()) ks.push(k); return ks; });
  check("{...s} spread", variant, "{x:1,y:2}", () => ({ ...mk() }));
  check("JSON.stringify(s)", variant, '{"x":1,"y":2}', () => JSON.stringify(mk()));
  check("structuredClone(s)", variant, "{x:1,y:2}", () => structuredClone(mk()));
  check("Object.hasOwn(s,'x')", variant, "true", () => Object.hasOwn(mk(), "x"));
  check("getOwnPropertyDescriptor(s,'x')", variant, "data descriptor {value:1,writable:true,...}", () => Object.getOwnPropertyDescriptor(mk(), "x"));
  check("Object.entries(s)", variant, "[['x',1],['y',2]]", () => Object.entries(mk()));
  check("Object.assign({}, s)", variant, "{x:1,y:2}", () => Object.assign({}, mk()));
  check("util.inspect / console.log", variant, "{ x: 1, y: 2 }", () => util.inspect(mk()));
  check("Object.freeze(s); s.x = 9", variant, "throws or ignored (frozen)", () => { const o = mk(); Object.freeze(o); o.x = 9; return o.x; });
  check("Object.getPrototypeOf(s) === Object.prototype", variant, "true", () => Object.getPrototypeOf(mk()) === Object.prototype);
  check("s.constructor / s.toString()", variant, "Object / [object Object]", () => { const o = mk(); return [typeof o.constructor, typeof o.toString]; });
  check("assert.deepStrictEqual(s, {x:1,y:2})", variant, "passes", () => { util.isDeepStrictEqual(mk(), { x: 1, y: 2 }); return util.isDeepStrictEqual(mk(), { x: 1, y: 2 }); });
}
check("delete s.x (non-configurable accessor)", "O sealed", "true, observed", () => {
  "use strict";
  const o = makeO({ x: 1, y: 2 }, false);
  return delete o.x;
});
// reference: what a Proxy store reports for the same probes
{
  const mkProxy = () => {
    const raw = { x: 1, y: 2 };
    return new Proxy(raw, {
      get(t, k) { if (typeof k === "string") note(`get ${k}`); return t[k]; },
      set(t, k, v) { note(`set ${k}`); t[k] = v; return true; },
      has(t, k) { note(`has ${String(k)}`); return k in t; },
      deleteProperty(t, k) { note(`delete ${String(k)}`); return delete t[k]; },
      ownKeys(t) { note("ownKeys"); return Reflect.ownKeys(t); },
    });
  };
  const variant = "Proxy (reference)";
  check("delete s.x", variant, "", () => { const o = mkProxy(); const r = delete o.x; return { deleteReturned: r, inAfter: "x" in o, keys: Object.keys(o) }; });
  check("Object.keys(s)", variant, "", () => Object.keys(mkProxy()));
  check("structuredClone(s)", variant, "", () => structuredClone(mkProxy()));
  check("util.inspect / console.log", variant, "", () => util.inspect(mkProxy()));
  check("getOwnPropertyDescriptor(s,'x')", variant, "", () => Object.getOwnPropertyDescriptor(mkProxy(), "x"));
  check("Object.getPrototypeOf(s) === Object.prototype", variant, "", () => Object.getPrototypeOf(mkProxy()) === Object.prototype);
  check("assert.deepStrictEqual(s, {x:1,y:2})", variant, "", () => util.isDeepStrictEqual(mkProxy(), { x: 1, y: 2 }));
}

if (process.argv[2] !== "mem") {
  let last = "";
  for (const r of rows) {
    if (r.variant !== last) console.log(`\n=== ${(last = r.variant)} ===`);
    console.log(`${r.name}\n    result  : ${r.shown}\n    observed: ${r.traps}${r.expected ? `\n    wanted  : ${r.expected}` : ""}`);
  }
} else {
  // creation cost and retained memory for 1,000 rows of {id,label,n}
  const N = 1000;
  const mkRows = () => Array.from({ length: N }, (_, i) => ({ id: i, label: "row " + i, n: 0 }));
  const quiet = { get(t, k) { return t[k]; }, set(t, k, v) { t[k] = v; return true; } };
  const kinds = {
    "raw rows only (baseline)": (rs) => rs,
    "Proxy per row (shared handler)": (rs) => rs.map((r) => new Proxy(r, quiet)),
    "Proxy per row + handler object per row": (rs) => rs.map((r) => new Proxy(r, { t: r, n: undefined, v: 0, __proto__: quiet })),
    "O: own accessors per row": (rs) => rs.map((r) => makeO(r)),
    "P: per-shape prototype accessors": (rs) => rs.map((r) => makeP(r)),
  };
  const gc = globalThis.gc;
  for (const [name, wrap] of Object.entries(kinds)) {
    // time: median of 15 runs of wrapping 1,000 fresh rows (row construction excluded)
    const ts = [];
    for (let r = 0; r < 25; r++) {
      const rs = mkRows();
      const a = process.hrtime.bigint();
      const w = wrap(rs);
      const d = Number(process.hrtime.bigint() - a);
      if (r >= 10) ts.push(d / N);
      if (!w) throw 0;
    }
    ts.sort((a, b) => a - b);
    let bytes = NaN;
    if (gc) {
      const keep = [];
      gc(); gc();
      const before = process.memoryUsage().heapUsed;
      for (let r = 0; r < 20; r++) keep.push(wrap(mkRows()));
      gc(); gc();
      bytes = (process.memoryUsage().heapUsed - before) / (20 * N);
      if (!keep.length) throw 0;
    }
    console.log(`${name.padEnd(42)} wrap ${ts[ts.length >> 1].toFixed(0).padStart(5)} ns/row   heap ${bytes.toFixed(0).padStart(5)} B/row (incl. the raw row)`);
  }
}
