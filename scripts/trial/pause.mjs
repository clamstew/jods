// node scripts/trial/pause.mjs [dist] [seconds]: readers that read nothing for a while, because of a plain variable or an error. After the pause, a write that changes what a reader would show has to call it.
import { resolve } from "node:path"; const [, , dist = "dist", seconds = 10] = process.argv; globalThis.HTMLElement = class { getAttribute() { return null; } get firstElementChild() { return null; } hasAttribute() { return false; } setAttribute() {} }; globalThis.customElements = { define() {}, get() {} };
const tick = () => new Promise((f) => setImmediate(f)); console.error = console.warn = () => {};
{
  const d = resolve(dist), { store, computed, onUpdate, json } = await import(d + "/index.js"), { JodsElement } = await import(d + "/element.js");
  let n = 0, wrong = 0, first = "", x; const rnd = (k) => (x = (x * 48271) % 2147483647) % k, end = performance.now() + seconds * 1000, late = [];
  for (let seed = 1; performance.now() < end; seed++, n++) {
    x = ((seed * 7919) % 2147483646) + 1; const S = [0, 1, 2].map(() => store({ n: 0, e: 0, i: 0, d: 0, rows: [{ v: 1 }, { v: 2 }], o: { a: 1 } })), any = () => S[rnd(3)], log = [];
    const row = computed(() => S[0].rows[S[1].i % 2]?.v), sum = computed(() => S[2].rows.reduce((a, r) => a + (r.v || 0), 0) + S[0].n);
    const looks = [(s) => s.n, (s) => s.e?.v ?? s.e, (s) => s.rows.map((r) => r.v).join(), (s) => s.o.a, (s) => Object.keys(s.o).join(), () => row(), () => sum(), (s) => s.rows.length, (s) => JSON.stringify(json(s))];
    const readers = Array.from({ length: 4 }, (_, id) => { const a = [looks[rnd(9)], any(), looks[rnd(9)], any()], own = any(), see = () => { try { return String(a[0](a[1])) + "|" + String(a[2](a[3])); } catch (e) { return "E" + e.message; } };
      // Taken as a whole, a subscriber follows only its own store
      const r = { see, pause: 0, saw: "", foreign: [0, 2].some((i) => a[i] === looks[8] && a[i + 1] !== own), el: rnd(3) === 0 }; const body = () => { if (r.pause === 1) return; if (r.pause === 2) throw new Error("not now"); r.saw = see(); };
      if (r.el) { class E extends JodsElement { render() { body(); } } const el = new E(); el.localName = "x-e"; r.stop = () => el.disconnectedCallback(); el.connectedCallback(); } else r.stop = onUpdate(own, body); return r; });
    const writes = [() => (any().n = rnd(5)), () => (any().e = rnd(2) ? { v: rnd(5) } : rnd(5)), () => { const s = any(); if (s.e?.v !== undefined) s.e.v = rnd(9); }, () => (any().i = rnd(3)), () => (any().rows[rnd(2)] = { v: rnd(9) }), () => { const r = any().rows[rnd(2)]; if (r) r.v = rnd(9); }, () => any().rows.push({ v: rnd(4) }), () => any().rows.splice(rnd(2), 1), () => { const s = any(); if (rnd(2)) s.o["k" + rnd(2)] = 1; else delete s.o["k" + rnd(2)]; }, () => (any().o = { a: rnd(5) })];
    const write = () => { const w = rnd(10); try { writes[w](); } catch {} log.push(w); };
    for (let turn = 0; turn < 12; turn++) {
      const r = readers[rnd(4)]; r.pause = 1 + rnd(2); log.push("pause"); for (let i = rnd(4); i--; ) { write(); if (rnd(2)) await tick(); } await tick(); r.pause = 0; log.push("go on");
      await tick(); let bad; // a write after the pause that changes what a reader would show has to call it
      for (let i = 5; i-- && !bad; ) { const was = readers.map((q) => q.see()); write(); const now = readers.map((q) => q.see()); await tick(); await tick(); bad = readers.find((q, k) => !q.foreign && was[k] !== now[k] && q.saw !== now[k]); }
            if (bad) { late.push(bad.el ? "element" : "subscriber"); wrong++; first ||= `seed ${seed} turn ${turn} ${bad.el ? "element" : "subscriber"} shows ${bad.saw}, there is ${bad.see()}  ${log.slice(-9).join()}`; break; }
    }
    readers.forEach((r) => r.stop());
  }
  console.log(`${n} programs, ${wrong} with a reader that is behind (${late.filter((l) => l === "element").length} elements)`, first);
}
