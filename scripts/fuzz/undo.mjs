// node scripts/fuzz/undo.mjs <folder with dist> [programs]: undo(), redo() and clear() also in subscribers, next to getters and with a store inside.
// Prints one line for each program: the state, the steps, the index and canUndo after each write. Compare two versions with diff.
// Half of the programs have no subscriber that calls undo() and so on. Say `quiet` as the third argument for only those: they should all be the same.
import { pathToFileURL } from "node:url";
const [, , dir, count = 3000, quiet] = process.argv, d = pathToFileURL(dir + "/dist/");
const { store, onUpdate } = await import(d + "index.js"), { history } = await import(d + "history.js"), { batch } = await import(d + "batch.js");
// In 4.x a getter keeps its first value, so its value is left out here.
const canon = (v) => JSON.stringify(v, (k, e) => /^(half|odd)$/.test(k) ? undefined : (e && typeof e === "object" && !Array.isArray(e) ? Object.fromEntries(Object.entries(e).sort()) : e));
for (let seed = 1; seed <= count; seed++) {
  let x = (seed * 2654435761) >>> 0 || 1;
  const r = (n) => ((x ^= x << 13), (x >>>= 0), (x ^= x >>> 17), (x ^= x << 5), (x >>>= 0), x % n);
  const c = store({ q: 0 });
  const s = store({ get odd() { return [this.a, this.b].filter((n) => n % 2); }, c, a: 0, b: 0, edits: 0, o: { p: 0 }, get half() { return this.a / 2; }, set half(to) { this.a = to * 2; this.edits++; } });
  const h = history(s, r(3) ? {} : { maxEntries: 4 }), out = [];
  for (let i = r(2) && !quiet ? 1 + r(3) : 0; i--; ) {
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
    else if (k === 6) batch(s, () => { [write, () => (s.c.q = r(4))][r(2)](); if (r(2)) void h.canUndo; if (r(2)) write(); }); // outside of a batch, 4.x does not notice the store inside
    else if (k === 7) h.redo();
    else h.undo();
    out.push([s, h.getEntries().map((e) => e.state), h.getCurrentIndex(), h.canUndo, h.canRedo]);
    out[out.length - 1] = canon(out[out.length - 1]);
  }
  console.log(seed, out.join(" | "));
}
process.exit(0);
