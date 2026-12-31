import * as R from "react";
import { createRoot } from "react-dom/client";
import { store, computed, json, flush } from "jods";
import { history } from "jods/history";
import { useJods } from "hook";
const { memo, Suspense, StrictMode, Activity, lazy, useState, useEffect, useLayoutEffect, startTransition, useDeferredValue } = R;
const P = !!globalThis.PREACT;
let n = 1; const pick = (m) => (n = (n * 48271) % 2147483647) % m;
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
let S = [], ids = 0, counts = new Map(), slow = new Map(), heavy = 0;
const burn = () => { for (const end = performance.now() + heavy; performance.now() < end; ); };
const Q = [
  (s) => s.a, (s) => s.rows.map((r) => r.t).join(), (s) => (s.sel ? "A" + s.a : "B" + s.b), (s) => s.total, (s) => Object.keys(s.map).join(),
  (s) => s.rows.length, (s) => s.rows[1]?.k.u, (s) => JSON.stringify(s.map), (s) => String("x" in s.map), (s) => s.rows.filter((r) => r.on).map((r) => r.k.u + r.t).join("|"),
  (s) => s.b, (s) => s.rows.at(-1)?.t, (s) => [...s.rows].reverse().map((r) => r.id).join(), (s) => Object.entries(s.map).join(";"), (s) => s.both, (s) => s.rows.indexOf(s.rows[1]) + ":" + s.rows.includes(s.rows[0]),
];
const mk = (i) => { const s = store({ a: 0, b: 0, sel: 0, page: 0, w: 0, map: {}, rows: [], total: computed(() => s.rows.reduce((x, r) => x + r.t, 0)), both: computed(() => s.a + "&" + S[(i + 1) % 3].b) }); for (let k = pick(4); k--; ) s.rows.push(row()); return s; };
const row = () => ({ id: ++ids, t: pick(4), on: !pick(2), k: { u: pick(3) } });
const count = (id) => counts.set(id, (counts.get(id) ?? 0) + 1);
const str = (x) => (x === undefined || x === null ? "" : String(x));
const Plain = ({ d }) => { count(d.id); burn(); const st = useJods(S[d.s]); return <b>{str(Q[d.q](st))}</b>; };
const Sel = ({ d }) => { count(d.id); const v = useJods(S[d.s], Q[d.q]); return <b>{str(v)}</b>; };
const SelRow = ({ d }) => { count(d.id); const v = useJods(S[d.s], (s) => s.rows); return <b>{v.map((r) => r.t + "" + r.k.u).join()}</b>; };
const Two = ({ d }) => { count(d.id); const x = useJods(S[d.s]), y = useJods(S[(d.s + 1) % 3]); return <b>{str(Q[d.q](x))}/{str(Q[(d.q + 3) % Q.length](y))}</b>; };
const Kid = ({ row }) => <u>{row.t}{row.on ? row.k.u : ""}</u>;
const Rows = ({ d }) => { count(d.id); return <b>{useJods(S[d.s]).rows.map((r) => <Kid key={r.id} row={r} />)}</b>; };
const Waits = ({ d }) => { count(d.id); const st = useJods(S[d.s]), p = st.page; let w = slow.get(d.s + "." + p); if (!w) slow.set(d.s + "." + p, (w = { p: new Promise((r) => setTimeout(() => (w.done = 1, r()), pick(9))) })); if (!w.done) throw w.p; return <b>{p}:{str(Q[d.q](st))}</b>; };
const Writes = ({ d }) => { count(d.id); const st = useJods(S[d.s]); (d.id % 2 ? useEffect : useLayoutEffect)(() => { if (S[d.s].w !== S[d.s].a) S[d.s].w = S[d.s].a; }); st.a; return <b>{st.w}</b>; };
const WritesOnce = ({ d }) => { count(d.id); const st = useJods(S[d.s]); (d.id % 2 ? useEffect : useLayoutEffect)(() => { S[d.s].map["m" + (d.id % 3)] = d.id; return () => { S[d.s].map["g" + (d.id % 3)] = d.id; }; }, []); return <b>{Object.keys(st.map).join()}</b>; };
const Own = ({ d }) => { count(d.id); const [q, set] = useState(d.q), st = useJods(S[d.s]); d.go = () => set((x) => (d.now = (x + 1) % Q.length)); return <b data-q={q}>{q}={str(Q[q](st))}</b>; };
const T = { Plain, Sel, SelRow, Two, Rows, Waits, Writes, WritesOnce, Own }, M = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, memo(v)]));
const LAZY = {};
const C0 = globalThis.CONF ?? {}; const names = C0.names ? C0.names : P ? ["Plain", "Plain", "Two", "Rows", "Waits", "Writes", "WritesOnce", "Own"] : Object.keys(T);
const Node = ({ d }) => {
  if (d.kids) {
    const kids = d.kids.map((k) => <Node key={k.id} d={k} />);
    if (d.t === "group") return <div>{kids}</div>;
    if (d.t === "suspense") return <Suspense fallback={<i>…</i>}><div>{kids}</div></Suspense>;
    if (d.t === "activity") return P ? <div>{d.on ? kids : null}</div> : <Activity mode={d.on ? "visible" : "hidden"}><div>{kids}</div></Activity>;
    if (d.t === "strict") return <StrictMode><div>{kids}</div></StrictMode>;
  }
  let C = (d.memo ? M : T)[d.t];
  if (d.lazy) C = LAZY[d.id] ||= lazy(() => new Promise((r) => setTimeout(() => r({ default: T[d.t] }), d.lazy)));
  return <C d={d} />;
};
const leaf = () => ({ id: ++ids, t: names[pick(names.length)], s: pick(3), q: pick(Q.length), memo: !pick(2), lazy: C0.lazy === 0 || pick(6) ? 0 : 1 + pick(5) });
const tree = (deep = 0) => ({ id: ++ids, t: (C0.groups ?? ["group", "suspense", "suspense", "activity", "strict"])[pick(C0.groups?.length ?? 5)], on: !!pick(3), kids: Array.from({ length: 1 + pick(4) }, () => (deep < 2 && !pick(3) ? tree(deep + 1) : leaf())) });
const all = (d, l = []) => (l.push(d), d.kids?.forEach((k) => all(k, l)), l);
const copy = (d) => ({ ...d, kids: d.kids?.map(copy) });
const now = (d) => { // what it has to show
  const s = S[d.s];
  switch (d.t) {
    case "Plain": case "Sel": return `<b>${str(Q[d.q](s))}</b>`;
    case "SelRow": return `<b>${s.rows.map((r) => r.t + "" + r.k.u).join()}</b>`;
    case "Two": return `<b>${str(Q[d.q](s))}/${str(Q[(d.q + 3) % Q.length](S[(d.s + 1) % 3]))}</b>`;
    case "Rows": return `<b>${s.rows.map((r) => `<u>${r.t}${r.on ? r.k.u : ""}</u>`).join("")}</b>`;
    case "Waits": return `<b>${s.page}:${str(Q[d.q](s))}</b>`;
    case "Writes": return `<b>${s.a}</b>`;
    case "WritesOnce": return `<b>${Object.keys(s.map).join()}</b>`;
    case "Own": return null;
    case "activity": if (!d.on) return "<div>-</div>";
  }
  return `<div>${d.kids.map((k) => now(k) ?? "<b>own</b>").join("")}</div>`;
};
const shown = (el) => {
  const c = el.cloneNode(true);
  c.querySelectorAll("div").forEach((d) => d.style.display === "none" && (d.removeAttribute("style"), (d.innerHTML = "-")));
  return c;
};
const text = (el) => { const c = shown(el); if (P) c.querySelectorAll("div:empty").forEach((d) => (d.innerHTML = "-")); let bad = ""; c.querySelectorAll("b[data-q]").forEach((b) => { const q = +b.dataset.q; b.removeAttribute("data-q"); b.dataset.t = b.textContent; }); return c.innerHTML.replace(/<!--.*?-->/gs, "").replace(/ style=""/g, ""); };
const ownOk = (d, el) => 1;
const unesc = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
const deps = {};
const errors = []; const ce = console.error; console.error = (...a) => { errors.push(a.map((x) => x?.stack ?? String(x)).join(" ").slice(0, 400)); };
window.addEventListener("error", (e) => errors.push("window " + e.message + (e.error?.stack ?? "").slice(0, 1500))); window.addEventListener("unhandledrejection", (e) => errors.push("rejection " + (e.reason?.stack ?? e.reason)));
window.run = async ({ from, ms, only, inRender }) => {
  const out = [], end = Date.now() + ms; let programs = 0, steps = 0, exact = 0;
  for (let seed = only || from; only ? seed === only : Date.now() < end && out.length < 6; seed++) {
    n = (seed * 7919) % 2147483647; ids = 0; for (const k in LAZY) delete LAZY[k]; programs++; heavy = pick(4) ? 0 : 2; slow.clear(); counts.clear(); S = []; for (let i = 0; i < 3; i++) S.push(mk(i)); globalThis.STORES = S;
    if (!pick(4)) S[0].inner = S[1];
    const h = history(S[0]), log = [], errs = errors.length;
    const pages = [0, 1].map(() => { const box = document.body.appendChild(document.createElement("main")), p = { box, d: tree(), root: createRoot(box), draw: () => p.root.render(<Suspense fallback="root"><Node d={p.d} /></Suspense>), alive: 1 }; p.draw(); return p; });
    const page = () => pages[pick(2)];
    const change = (p, f) => { const d = copy(p.d); f(all(d), d); p.d = d; };
    const s = () => S[pick(3)], r = (s) => s.rows[pick(s.rows.length || 1)];
    const acts = {
      a: () => s().a++, b: () => (s().b = pick(3)), sel: () => { const x = s(); x.sel = x.sel ? 0 : 1; }, map: () => (s().map["xyz"[pick(3)]] = pick(3)), del: () => { delete s().map["xyz"[pick(3)]]; }, mapNew: () => (s().map = { x: pick(2) }),
      push: () => s().rows.push(row()), pop: () => s().rows.pop(), t: () => { const x = r(s()); if (x) x.t = pick(4); }, on: () => { const x = r(s()); if (x) x.on = !x.on; }, u: () => { const x = r(s()); if (x) x.k.u = pick(3); }, k: () => { const x = r(s()); if (x) x.k = { u: pick(3) }; },
      turn: () => s().rows.reverse(), filter: () => { const x = s(); x.rows = x.rows.filter((r) => r.t); }, undo: () => h.undo(), redo: () => h.redo(), page: () => s().page++, back: () => { const x = s(); if (x.page) x.page--; },
      swap: () => { const p = page(); change(p, (l) => { const d = l[pick(l.length)]; if (!d.kids) d.s = pick(3); }); p.draw(); },
      ask: () => { const p = page(); change(p, (l) => { const d = l[pick(l.length)]; if (!d.kids && d.t !== "Own") d.q = pick(Q.length); }); p.draw(); },
      later: () => { const p = page(); change(p, (l) => { const d = l[pick(l.length)]; if (!d.kids) { d.s = pick(3); if (d.t !== "Own") d.q = pick(Q.length); } }); startTransition(() => p.draw()); },
      hide: () => { const p = page(); change(p, (l) => l.forEach((d) => d.t === "activity" && !pick(2) && (d.on = !d.on))); p.draw(); },
      hideLater: () => { const p = page(); change(p, (l) => l.forEach((d) => d.t === "activity" && !pick(2) && (d.on = !d.on))); startTransition(() => p.draw()); },
      add: () => { const p = page(); change(p, (l) => { const g = l.filter((d) => d.kids); g[pick(g.length)].kids.splice(pick(3), 0, pick(4) ? leaf() : tree(1)); }); p.draw(); },
      gone: () => { const p = page(); change(p, (l) => { const g = l.filter((d) => d.kids); g[pick(g.length)].kids.splice(pick(3), 1); }); pick(2) ? p.draw() : startTransition(() => p.draw()); },
      move: () => { const p = page(); change(p, (l) => { const g = l.filter((d) => d.kids); g[pick(g.length)].kids.reverse(); }); p.draw(); },
      own: () => { const p = page(), l = all(p.d).filter((d) => d.t === "Own" && d.go); const d = l[pick(l.length || 1)]; if (d) pick(2) ? d.go() : startTransition(() => d.go()); },
      anew: () => { const p = page(); p.root.unmount(); if (!pick(2)) s().a++; p.root = createRoot(p.box); p.draw(); },
      inT: () => startTransition(() => { s().a++; acts.t(); }), flush: () => flush(),
    }, an = C0.acts ?? Object.keys(acts);
    let ok = 1;
    for (let step = 0; ok && step < 12; step++) {
      for (let k = 1 + pick(5); k--; ) { const a = an[pick(an.length)]; log.push(a); acts[a](); if (!pick(3)) { log.push("·"); await wait(pick(3) * 2); } }
      steps++;
      const look = () => pages.map((p) => { let own = ""; const c = text(p.box); const el = document.createElement("div"); el.innerHTML = c; el.querySelectorAll("b[data-t]").forEach((b) => { const m = /^(\d+)=(.*)$/s.exec(b.dataset.t); b.dataset.m = m[1]; }); return [el, now(p.d)]; });
      let bad;
      for (let i = performance.now(); ; ) {
        await wait(0); bad = "";
        for (const p of pages) {
          const el = document.createElement("div"); el.innerHTML = text(p.box);
          // Own ones: their question is in the page, the answer has to be that of the store
          const owns = [...el.querySelectorAll("b[data-t]")], want = all(p.d).length;
          owns.forEach((b) => { b.removeAttribute("data-t"); b.innerHTML = "own"; });
          const a = unesc(el.innerHTML), b = unesc(P ? now(p.d).replaceAll("<div></div>", "<div>-</div>") : now(p.d)); if (a !== b) bad = `is  ${a}\n   not ${b}`;
          const vis = (d, l = []) => (d.t === "Own" && l.push(d), (d.t !== "activity" || d.on) && d.kids?.forEach((k) => vis(k, l)), l), v = vis(p.d), real = [...shown(p.box).querySelectorAll("b[data-q]")];
          if (!bad) v.forEach((d, i) => { const q = +real[i].dataset.q, t = real[i].textContent, w = `${q}=${str(Q[q](S[d.s]))}`; if (t !== w) bad = `own ${d.id}: is ${t} not ${w}`; });
        }
        if (!bad || performance.now() > i + 1500) break;
      }
      const e = errors.slice(errs).filter((x) => !/not wrapped in act|suspended by an uncached|state update on a component that hasn't mounted yet/.test(x));
      if (e.length) bad = "error " + e[0];
      if (bad) { ok = 0; out.push(`WRONG seed ${seed} step ${step}: ${log.slice(-12).join(" | ")}\n   ${bad}`); break; }
      // Does it draw no more often than needed? One write, everything else at rest
      if (!pick(2)) {
        await wait(320); const strictIds = new Set(), sees = new Map(), hidden = new Set(); const mark = (d, st, hid) => { if (d.t === "strict") st = 1; if (d.t === "activity" && !d.on) hid = 1; if (st) strictIds.add(d.id); if (hid) hidden.add(d.id); d.kids?.forEach((k) => mark(k, st, hid)); }; pages.forEach((p) => mark(p.d));
        const leaves = pages.flatMap((p) => all(p.d)).filter((d) => !d.kids && !hidden.has(d.id) && ["Plain", "Sel", "SelRow", "Rows", "Two"].includes(d.t)), val = () => leaves.map((d) => now(d)), before = val();
        counts.clear(); const a = ["a", "b", "map", "push", "t", "u", "on", "turn", "sel"][pick(9)]; if (pages.flatMap((p) => all(p.d)).some((d) => /^W/.test(d.t))) continue;
        acts[a](); if (!pick(2)) acts[a](); await wait(30); const after = val();
        leaves.forEach((d, i) => { const c = counts.get(d.id) ?? 0, per = strictIds.has(d.id) ? 2 : 1; exact++; const sel = /^Sel$/.test(d.t); if (c > per || (sel && before[i] === after[i] && c)) out.push(`OFTEN seed ${seed} step ${step} ${a}: ${d.t} q${d.q} drew ${c} times (${per}), ${before[i]} -> ${after[i]}`); });
        if (out.length > 5) break;
      }
    }
    h.destroy(); pages.forEach((p) => (p.root.unmount(), p.box.remove()));
    await wait(0);
    // nobody listens any more
    const left = S.map((s) => { const x = s[Symbol.for("jods.n")].s; return [x.w.size, x.e?.size ?? 0]; }).flat().filter(Boolean); if (ok && left.length) { await wait(400); const l2 = S.map((s) => { const x = s[Symbol.for("jods.n")].s; return [x.w.size, x.e?.size ?? 0]; }); if (l2.flat().some(Boolean) && !(P && (C0.lazy !== 0 || names.includes("Waits")))) out.push(`LEAK seed ${seed}: ${JSON.stringify(l2)} ${log.slice(-6)}`); }
  }
  return [...out, `${programs} programs, ${steps} steps, ${exact} counted, ${out.length} wrong`];
};
