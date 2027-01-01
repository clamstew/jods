// node react1.mjs r19 SEEDS FROM
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { JSDOM } from "jsdom"; import { rng as mk } from "./lib.mjs";
const dir = process.cwd() + "/" + process.argv[2] + "/"; const req = createRequire(dir + "x.js");
const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true }); for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver"]) globalThis[k] = k === "window" ? dom.window : dom.window[k]; 
const React = req("react"), { createRoot } = req("react-dom/client"); const imp = (n) => import(pathToFileURL(dir + "node_modules/jods/dist/" + n).href);
const J = await imp("index.js"), { useJods } = await imp("react.js"); const { store, computed, json, flush } = J;
const h = React.createElement, { useState, useDeferredValue, startTransition, Suspense, StrictMode, memo, useEffect } = React;
const SEEDS = +process.argv[3] || 50, FROM = +process.argv[4] || 0, SLOW = +(process.env.SLOW ?? 0.4);
const errs = []; console.error = (...a) => errs.push(a.map(String).join(" ").slice(0, 300)); dom.window.addEventListener("error", (e) => errs.push("window " + e.message));
const burn = () => { const t = performance.now(); while (performance.now() - t < SLOW); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let commits = 0, tears = 0, bad = 0, checks = 0, drawn = 0, firstTear;
for (let seed = FROM; seed < FROM + SEEDS && bad < 4; seed++) {
  const r = mk(seed); const s = store({ n: 0, m: 0, k: "a", show: true, rows: [{ id: 1, v: 1 }, { id: 2, v: 2, sub: { x: 1 } }, { id: 3, v: 3 }], twice: computed(() => s.n * 2), big: computed(() => s.rows.filter((x) => x.v > 1).map((x) => x.v).join("-")) }), u = store({ z: 0 });
  const pend = new Map(); const wait = (k) => { let p = pend.get(k); if (!p) { p = new Promise((res) => setTimeout(() => { p.done = 1; res(); }, 3)); pend.set(k, p); } if (!p.done) throw p; };
  const C = {
    n: () => { const st = useJods(s); burn(); drawn++; return h("i", { className: "tear" }, st.n); },
    nsel: () => { const n = useJods(s, (x) => x.n); burn(); return h("i", { className: "tear" }, n); },
    nobj: () => { const o = useJods(s, (x) => ({ a: [x.n] })); burn(); return h("i", { className: "tear" }, o.a[0]); },
    twice: () => { const st = useJods(s); burn(); return h("i", { className: "tear2" }, st.twice / 2); },
    big: () => h("b", null, useJods(s).big), bigsel: () => h("b", null, useJods(s, (x) => x.big)),
    rows: () => h("b", null, useJods(s).rows.map((x) => x.id + ":" + x.v + (x.sub?.x ?? "")).join()),
    rowsel: () => h("b", null, useJods(s, (x) => x.rows).map((x) => x.id + ":" + x.v + (x.sub?.x ?? "")).join()),
    json: () => h("b", null, JSON.stringify(json(useJods(s)))), 
    cond: () => { const st = useJods(s); return h("b", null, st.show ? st.m : st.rows.length); },
    pick: ({ i }) => { const v = useJods(s, (x) => x.rows[i]?.v); burn(); return h("b", null, String(v)); },
    pick2: ({ i }) => { const st = useJods(s); return h("b", null, String(st.rows[i]?.v)); },
    other: () => { const a = useJods(s), b = useJods(u); return h("b", null, a.m + "/" + b.z); },
    cross: () => h("b", null, useJods(s, (x) => x.m + u.z)),
    defer: () => { const st = useJods(s), d = useDeferredValue(st.n); burn(); return h("b", null, d); },
    susp: () => { const st = useJods(s); wait("m" + (st.m % 3)); return h("b", null, st.m); },
    swap: ({ i }) => { const st = useJods(i % 2 ? s : u); return h("b", null, i % 2 ? st.m : st.z); },
    swapsel: ({ i }) => h("b", null, useJods(i % 2 ? s : u, (x) => (i % 2 ? x.m : x.z))),
  };
  const kinds = process.env.K ? process.env.K.split(",") : Object.keys(C), E = { n: () => s.n, nsel: () => s.n, nobj: () => s.n, twice: () => s.n, big: () => s.big, bigsel: () => s.big, rows: () => s.rows.map((x) => x.id + ":" + x.v + (x.sub?.x ?? "")).join(), json: () => JSON.stringify(json(s)), cond: () => (s.show ? s.m : s.rows.length), pick: (i) => String(s.rows[i]?.v), other: () => s.m + "/" + u.z, cross: () => s.m + u.z, defer: () => s.n, susp: () => s.m, swap: (i) => (i % 2 ? s.m : u.z) }; E.rowsel = E.rows; E.pick2 = E.pick; E.swapsel = E.swap;
  let set; let want = Array.from({ length: 12 }, (_, j) => ({ key: j, t: r.pick(kinds), i: r.i(4) })); let key = 20;
  const Cell = memo(({ t, i }) => h(C[t], { i }));
  const App = () => { const [l, f] = useState(want); set = f; return h("div", null, l.map((c) => h(Suspense, { key: c.key, fallback: "wait" }, h("p", null, r.memo ? h(Cell, c) : h(C[c.t], { i: c.i }))))); };
  r.memo = r() < 0.5; const strict = r() < 0.5;
  const el = document.createElement("main"); document.body.append(el); const root = createRoot(el, { onUncaughtError: (e) => errs.push("uncaught " + e.message), onRecoverableError: (e) => errs.push("recovered " + e.message) });
  const mo = new dom.window.MutationObserver(() => { commits++; const t = new Set([...el.querySelectorAll(".tear,.tear2")].filter((x) => !x.closest("[style*=none]")).map((x) => x.textContent)); if (t.size > 1) { tears++; firstTear ||= seed + ": " + [...t]; } }); mo.observe(el, { childList: true, subtree: true, characterData: true });
  root.render(strict ? h(StrictMode, null, h(App)) : h(App));
  while (!set) await sleep(2);
  const ops = [() => s.n++, () => s.n++, () => s.m++, () => u.z++, () => { s.show = !s.show; }, () => s.rows.push({ id: 9, v: r.i(5) }), () => s.rows.splice(r.i(4), 1), () => { const x = s.rows[r.i(4)]; if (x) x.v++; }, () => { const x = s.rows.find((x) => x.sub); if (x) x.sub.x++; }, () => { s.rows = s.rows.map((x) => ({ ...x })); }, () => s.rows.reverse(), () => { s.rows = json(s).rows; },
    () => { want = want.filter(() => r() < 0.7); set(want); }, () => { want = [...want, { key: key++, t: r.pick(kinds), i: r.i(4) }]; set(want); }, () => { want = want.map((c) => ({ ...c, i: (c.i + 1) % 4 })); set(want); }];
  const log = [];
  for (let i = 0; i < 12; i++) {
    for (let n = 1 + r.i(3); n--; ) { const o = r.i(ops.length); const how = r.i(4); log.push(o + "/" + how); if (how === 0) startTransition(ops[o]); else if (how === 1) { setTimeout(ops[o], r.i(6)); } else if (how === 2) { ops[o](); flush(); } else ops[o](); if (r() < 0.3) await sleep(r.i(5)); }
    if (r() < 0.5) { let has, right, j; checks++; for (let q = 0; q < 90; q++) { await sleep(q ? 10 : 20); has = [...el.querySelectorAll("p")].map((p) => p.textContent); right = want.map((c) => String(E[c.t](c.i))); j = right.findIndex((x, j) => x !== has[j]); if (j < 0 && has.length === right.length) break; }
      if (has.length !== right.length || j >= 0) { bad++; console.log(`seed ${seed} step ${i} strict ${strict} memo ${r.memo} ${want[j]?.t} i=${want[j]?.i}: has ${has[j]} right ${right[j]} (${has.length}/${right.length}) ${log.slice(-6)}`); break; } }
  }
  root.unmount(); el.remove(); await sleep(0);
  s.n++; flush();
  const S = s[Symbol.for("jods.n")].s, T = u[Symbol.for("jods.n")].s; if (S.w.size || T.w.size || S.e?.size || T.e?.size) { bad++; console.log("seed", seed, "left behind", S.w.size, T.w.size, S.e?.size, T.e?.size); }
}
console.log(process.argv[2], React.version, { commits, tears, firstTear, checks, bad, drawn, errs: errs.length, e: [...new Set(errs)].slice(0, 3) }); process.exit();
