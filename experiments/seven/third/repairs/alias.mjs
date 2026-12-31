globalThis.document = {}; const dir = process.argv[2];
const { store, flush, json } = await import(dir + "/dist/index.js"), { persist } = await import(dir + "/dist/live.js");
const disk = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };
const place = disk(), start = () => ({ a: [{}, { a: 2 }], b: { a: { b: 1 } }, c: 0 }), s = store(start()), end = persist(s, "x", place);
s.b.a.b = s.a; s.a = s.a[0]; flush(); // before the reload each place has its own
console.log("same object still:", s.a === s.b.a.b[0]);
s.a.z = 1; flush();
const was = JSON.stringify(s); end();
const t = store(start()); persist(t, "x", place); console.log("page  ", was); console.log("reload", JSON.stringify(t));
