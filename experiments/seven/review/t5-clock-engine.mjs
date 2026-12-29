// A (one clock): small checks of what a developer may not expect.
import { store, onUpdate } from "./jods.mjs";
const tick = async () => { for (let i = 0; i < 20; i++) await null; };
const errors = []; console.error = (...a) => errors.push(String(a[0]).slice(0, 70));
{ const s = store({ n: 0 }); onUpdate(s, () => { if (s.n < 10) s.n++; }); await tick(); s.n = 1; await tick();
  console.log("1. onUpdate(s, () => { if (s.n < 10) s.n++ }) ends with n =", s.n, "| errors:", errors.splice(0)); }
{ const s = store({ a: 0, b: 0 }); let runs = 0; onUpdate(s, () => { runs++; s.b = s.a + 1; }); onUpdate(s, () => { runs++; s.a = s.b + 1; }); await tick(); const r0 = runs;
  s.a = 100; await tick(); console.log("2. two subscribers that answer each other: runs", runs - r0, "a", s.a, "b", s.b, "| errors:", errors.splice(0));
  const before = runs; s.a = 5; await tick(); console.log("   next write: runs", runs - before, "a", s.a, "b", s.b, "| errors:", errors.splice(0)); }
{ const s = store({ x: 0, log: [] }); let seen = []; onUpdate(s, () => seen.push(s.x)); s.x = 1; s.x = 2; s.x = 0; await tick();
  console.log("3. x = 1; x = 2; x = 0 in one turn, subscriber saw:", seen); }
{ const s = store({ ok: true, v: 1 }); let threw = 0; onUpdate(s, () => { if (s.v < 0) throw Error("v must not be negative"); });
  try { s.v = -1; } catch { threw = 1; } await tick(); console.log("4. a subscriber that throws to refuse a write: the writer caught", threw, "| v =", s.v, "| console:", errors.splice(0)); }
