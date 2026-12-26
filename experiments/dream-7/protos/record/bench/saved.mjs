// What is in the storage, in letters: node bench/saved.mjs. Not a speed measurement.
import { load } from "../test/build.mjs";
const store = {}; let written = 0, biggest = 0;
globalThis.localStorage = new Proxy(store, { get: (t, k) => (k == "setItem" ? (key, text) => { t[key] = text; written += text.length + key.length; } : k == "removeItem" ? (key) => delete t[key] : t[k]) });
globalThis.addEventListener ??= () => {};
const { state, save, logOf } = await load();
const size = () => Object.entries(store).reduce((n, [k, v]) => n + k.length + v.length, 0);
for (const rows of [30, 1000]) {
  for (const k of Object.keys(store)) delete store[k];
  const s = state({ items: [] }), log = logOf(s); save(s, "list"); let only = 0; log.readers.add((m) => (only += JSON.stringify(m).length + 40));
  for (let i = 0; i < rows; i++) { s.items.push({ name: "Thing number " + i, packed: false }); if (rows < 100 || i % 100 == 99) log.flush(); }
  const plain = () => JSON.stringify(s).length; written = 0; const from = only; let r = 1;
  const rand = (n) => (r = (r * 48271) % 2147483647) % n;
  for (const edits of [100, 1000, 10000]) {
    biggest = 0; written = 0; const start = edits / 10 == 10 ? 0 : edits / 10;
    for (let i = start; i < edits; i++) { const item = s.items[rand(s.items.length)]; if (i % 3) item.packed = !item.packed; else item.name = "Thing number " + rand(9999); log.flush(); biggest = Math.max(biggest, size()); }
    console.log(`${rows} rows, ${edits} changes: plain JSON ${plain()}, here ${size()} (at most ${biggest}), only records ${only}; written per change: ${Math.round(written / (edits - start))}, plain ${plain()}`);
  }
}
const s = state({ items: [] }), log = logOf(s); for (let i = 0; i < 3000; i++) { s.items.push({ name: "x" + i, packed: false }); log.flush(); s.items.splice(0, 1); log.flush(); }
console.log("3,000 things added and removed again, list is empty: full piece", JSON.stringify(log.since()).length);
