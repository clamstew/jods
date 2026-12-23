// Fairest creation path for variant O: one cached descriptor map per shape,
// one Object.create(tail, descs) per row; versus a Proxy with its own handler.
const RAW = Symbol("raw");
const tail = new Proxy(Object.create(null), {});
const accessors = new Map();
const acc = (k) => accessors.get(k) || (accessors.set(k, { get() { return this[RAW][k]; }, set(v) { this[RAW][k] = v; }, enumerable: true, configurable: true }), accessors.get(k));
const shapeDescs = new Map();
function makeO2(raw) {
  // shape key: join of own keys (cheapest portable shape id available to JS)
  let sig = ""; for (const k in raw) sig += k + ",";
  let d = shapeDescs.get(sig);
  if (!d) { d = { [RAW]: { value: undefined, writable: true } }; for (const k in raw) d[k] = acc(k); shapeDescs.set(sig, d); }
  const o = Object.create(tail, d);
  o[RAW] = raw;
  return o;
}
class Row { constructor(raw) { this.r = raw; } get id() { return this.r.id; } get label() { return this.r.label; } get n() { return this.r.n; } set n(v) { this.r.n = v; } }
class M { constructor(t) { this.t = t; this.n = undefined; this.v = 0; } get(t, k) { return t[k]; } set(t, k, v) { t[k] = v; return true; } }
const N = 1000;
const mkRows = () => Array.from({ length: N }, (_, i) => ({ id: i, label: "row " + i, n: 0 }));
const kinds = {
  "Proxy + class handler per row": (rs) => rs.map((r) => new Proxy(r, new M(r))),
  "O2: Object.create(tail, cached descs)": (rs) => rs.map(makeO2),
  "hand-written class per shape (new Row)": (rs) => rs.map((r) => new Row(r)),
};
for (let pass = 0; pass < 3; pass++) {
  for (const [name, wrap] of Object.entries(kinds)) {
    const ts = [];
    for (let r = 0; r < 40; r++) {
      const rs = mkRows();
      const a = process.hrtime.bigint();
      const w = wrap(rs);
      const d = Number(process.hrtime.bigint() - a);
      if (r >= 15) ts.push(d / N);
      if (!w) throw 0;
    }
    ts.sort((a, b) => a - b);
    let bytes = NaN;
    if (globalThis.gc) {
      const keep = []; gc(); gc();
      const before = process.memoryUsage().heapUsed;
      for (let r = 0; r < 20; r++) keep.push(wrap(mkRows()));
      gc(); gc();
      bytes = (process.memoryUsage().heapUsed - before) / (20 * N) - 80;
      if (!keep.length) throw 0;
    }
    if (pass === 2) console.log(`${name.padEnd(42)} wrap ${ts[ts.length >> 1].toFixed(0).padStart(5)} ns/row   +${bytes.toFixed(0)} B/row over the raw row`);
  }
}
// do instances of O2 share one hidden class (so accessor reads stay monomorphic)?
const a = makeO2({ id: 1, label: "a", n: 0 }), b = makeO2({ id: 2, label: "b", n: 0 });
console.log("O2 instances share a hidden class:", %HaveSameMap(a, b), "| fast properties:", %HasFastProperties(a));
