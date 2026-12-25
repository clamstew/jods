// node scripts/fuzz/undo.mjs <folder with dist> [programs]: undo(), redo() and clear() also in subscribers, next to a `get` with a `set`.
// Prints one line for each program: the state, the steps and the index after each write. Compare two versions with diff.
import { pathToFileURL } from "node:url";
const [, , dir, count = 3000] = process.argv, d = pathToFileURL(dir + "/dist/");
const { store, onUpdate } = await import(d + "index.js"), { history } = await import(d + "history.js"), { batch } = await import(d + "batch.js");
// `half` is not in the steps of 4.x, so it is left out here.
const canon = (v) => JSON.stringify(v, (k, e) => k === "half" ? undefined : (e && typeof e === "object" && !Array.isArray(e) ? Object.fromEntries(Object.entries(e).sort()) : e));
for (let seed = 1; seed <= count; seed++) {
  let x = (seed * 2654435761) >>> 0 || 1;
  const r = (n) => ((x ^= x << 13), (x >>>= 0), (x ^= x >>> 17), (x ^= x << 5), (x >>>= 0), x % n);
  const s = store({ a: 0, b: 0, edits: 0, o: { p: 0 }, get half() { return this.a / 2; }, set half(to) { this.a = to * 2; this.edits++; } });
  const h = history(s, r(3) ? {} : { maxEntries: 4 }), out = [];
  for (let i = 1 + r(3); i--; ) {
    const key = "ab"[r(2)], at = r(4), act = r(4);
    let left = 2; // so that it ends
    onUpdate(s, () => {
      if (s[key] !== at || !left) return;
      left--;
      if (act === 0) h.undo();
      else if (act === 1) h.redo();
      else if (act === 2) h.clear();
      else h.flush();
    });
  }
  const write = () => { const v = r(4); [() => (s.a = v), () => (s.b = v), () => (s.o.p = v), () => (s.o = { p: v })][r(4)](); };
  for (let i = 12; i--; ) {
    const k = r(10);
    if (k < 6) write();
    else if (k === 6) batch(s, () => { write(); write(); });
    else if (k === 7) h.redo();
    else h.undo();
    out.push([s, h.getEntries().map((e) => e.state), h.getCurrentIndex()]);
    out[out.length - 1] = canon(out[out.length - 1]);
  }
  console.log(seed, out.join(" | "));
}
process.exit(0);
