import { html, render, Result } from "jods-src/html/runtime";
import * as L from "lit-html";
import { rng, makePool, tpl, change, nodesOf } from "./gen.js";

const fns = new Map(); let log = [];
const fn = (id) => { if (!fns.has(id)) fns.set(id, () => log.push(id)); return fns.get(id); };
const jn = new Map(), ln = new Map();
const node = (m, id) => { if (!m.has(id)) { const e = document.createElement("i"); e.textContent = "node" + id; m.set(id, e); } return m.get(id); };

export const toJods = (x, nm = jn) => x.t === "prim" ? x.v : x.t === "fn" ? fn(x.id) : x.t === "node" ? node(nm, x.id) : x.t === "list" ? x.items.map((i) => toJods(i, nm)) : html(x.def.js, ...x.vals.map((v) => toJods(v, nm)));
const KIND = { flow: L.html, svg: L.svg, math: L.mathml };
export const toLit = (x, s) => {
  if (x.t === "fn") return fn(x.id);
  if (x.t === "node") return node(ln, x.id);
  if (x.t === "list") return x.items.map((i) => toLit(i, s));
  if (x.t === "tpl") {
    const vals = []; x.def.slots.forEach((sl, i) => { if (!sl.jonly) vals.push(toLit(x.vals[i], sl)); });
    return (KIND[x.def.ctx] || L.html)(x.def.ls, ...vals);
  }
  const v = x.v;
  // what jods promises differently
  if (s.k === "child") return v == null || typeof v === "boolean" ? L.nothing : v;
  if (s.k === "attr") return v == null ? L.nothing : typeof v === "boolean" ? (/^aria-/i.test(s.name) ? "" + v : v ? "" : L.nothing) : "" + v;
  if (s.k === "part") return v == null || v === false ? "" : "" + v;
  if (s.k === "event") return v || null;
  return v;
};
const PROPS = ["fooBar", "_x", "title", "x-y", "$d", "data", "className", "ABC", "tabIndex", "value", "checked", "selected", "selectedIndex"];
export const ser = (n, lit, nosel) => {
  let out = "", tx = "";
  const flush = () => { if (tx) out += JSON.stringify(tx); tx = ""; };
  for (const c of (n.localName === "template" && n.content ? n.content : n).childNodes) {
    if (c.nodeType === 3) tx += c.data;
    else if (c.nodeType === 8) { if (/^\s*C:/.test(c.data)) { flush(); out += "<!--" + c.data.replace(/lit\$\d+\$/g, "") + "-->"; } else if (!lit) { flush(); out += "<!!" + c.data + ">"; } }
    else if (c.nodeType === 1) {
      flush(); if (c.localName === "select") nosel = c.querySelectorAll("option[selected]").length !== 1;
      out += "\n<" + c.namespaceURI.slice(-4) + ":" + c.localName + [...c.attributes].filter((a) => !(/^(class|title)$/.test(a.name) && a.value === "")).map((a) => " " + a.name + "=" + JSON.stringify(a.value)).sort().join("") + PROPS.map((p) => { const v = c[p]; return nosel && (/^sel/.test(p) || (p === "value" && c.localName === "select")) ? "" :  v === undefined || (typeof v === "object" && v && typeof v.baseVal === "string") ? "" : " ." + p + "=" + (Object.is(v, -0) ? "-0" : typeof v === "bigint" ? v + "n" : JSON.stringify(v) ?? String(v)); }).join("") + ">" + ser(c, lit, nosel) + "</>";
    }
  }
  flush(); return out;
};
const EV = ["click", "my-event", "Foo", "a:b", "x.y", "DOMThing", "foo", "domthing"];
const events = (root) => { const all = []; root.querySelectorAll("*").forEach((e, i) => { for (const n of EV) { log = []; e.dispatchEvent(new Event(n)); if (log.length) all.push(i + n + log); } }); return all.join(" "); };


export function replay(xs) {
  const J = document.createElement("div"), L1 = document.createElement("div");
  document.body.append(J, L1);
  try {
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      let jErr, lErr;
      try { L.render(toLit(x, { k: "child" }), L1); } catch (e) { lErr = e; }
      if (lErr) return { skip: String(lErr).slice(0, 100) };
      for (const q of L1.querySelectorAll('select')) if (q.querySelectorAll('option[selected]').length > 1) return { skip: 'two selected options' };
      try { render(J, toJods(x)); } catch (e) { jErr = e; }
      if (jErr) return { kind: "err", step: i, err: String(jErr.stack).slice(0, 700) };
      const a = ser(J), b = ser(L1, 1);
      const F = document.createElement("div"); document.body.append(F);
      render(F, toJods(x, new Map())); const c = ser(F); F.remove();
      if (a !== b) return { step: i, kind: "lit", a, b, c: c === b ? "fresh=lit" : c === a ? "fresh=jods" : "fresh is a third" };
      if (a !== c) return { step: i, kind: "fresh", a, b: c };
      const ea = events(J), eb = events(L1);
      if (ea !== eb) return { step: i, kind: "events", a: ea, b: eb };
    }
    return { ok: xs.length, size: J.querySelectorAll("*").length };
  } finally { try { render(J, html([""])); } catch {} J.remove(); L1.remove(); jn.clear(); ln.clear(); }
}
const NUL = { t: "prim", v: null };
const smaller = function* (x) { // one step smaller
  if (x.t === "list") { for (let i = 0; i < x.items.length; i++) yield { ...x, items: x.items.filter((_, j) => j !== i) }; for (let i = 0; i < x.items.length; i++) for (const y of smaller(x.items[i])) yield { ...x, items: x.items.with(i, y) }; }
  else if (x.t === "tpl") { for (let i = 0; i < x.vals.length; i++) if (x.vals[i].v !== null) yield { ...x, vals: x.vals.with(i, NUL) }; for (let i = 0; i < x.vals.length; i++) for (const y of smaller(x.vals[i])) yield { ...x, vals: x.vals.with(i, y) }; for (const v of x.vals) if (v.t === "tpl") yield v; }
};
export function shrink(xs, kind) {
  const bad = (ys) => { const q = replay(ys); return q.kind === kind; };
  const end = performance.now() + 8000;
  for (let again = true; again && performance.now() < end;) {
    again = false;
    for (let i = 0; i < xs.length; i++) { const ys = xs.filter((_, j) => j !== i); if (ys.length && bad(ys)) { xs = ys; again = true; break; } }
    if (again) continue;
    for (let i = 0; i < xs.length && !again; i++) for (const y of smaller(xs[i])) { const ys = xs.with(i, y); if (performance.now() > end) break; if (bad(ys)) { xs = ys; again = true; break; } }
  }
  return xs;
}
export function run(seed, steps, opt = {}) {
  const r = rng(seed), pool = makePool(r, opt), top = r.pick(pool.defs.flow);
  let x = tpl(r, pool, top, 0); const xs = [];
  for (let i = 0; i <= steps; i++) {
    for (;;) { const a = nodesOf(x); if (new Set(a).size === a.length) break; x = tpl(r, pool, top, 0); }
    xs.push(x); x = { ...x, vals: x.vals.map((v, j) => change(r, pool, x.def.slots[j], v, 0)) };
  }
  const q = replay(xs); if (q.ok || q.skip) return q;
  const small = shrink(xs.slice(0, q.step + 1), q.kind);
  return { seed, ...replay(small), xs: small };
}
const show = (x, ind = "") => x.t === "prim" ? (typeof x.v === "bigint" ? x.v + "n" : JSON.stringify(x.v) ?? "undefined") : x.t === "fn" ? "fn" + x.id : x.t === "node" ? "NODE" + x.id : x.t === "list" ? "[" + x.items.map((i) => show(i, ind + " ")).join(", ") + "]" : "html" + x.def.id + "`" + x.def.js.map((s, i) => s + (i < x.vals.length ? "${" + show(x.vals[i], ind + " ") + "}" : "")).join("") + "`";
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; const s = Math.max(0, i - 250); return { jods: a.slice(s, i + 250), other: b.slice(s, i + 250) }; };
export function many(from, n, steps, opt) {
  const bad = [], skips = {}; let ok = 0, els = 0;
  const end = performance.now() + (opt?.ms || 50000);
  let s = from;
  for (; s < from + n && bad.length < (opt?.max || 5) && performance.now() < end; s++) {
    const q = run(s, steps, opt);
    if (q.ok) { ok += q.ok; els += q.size; }
    else if (q.skip) skips[q.skip] = (skips[q.skip] || 0) + 1;
    else bad.push({ seed: q.seed, step: q.step, kind: q.kind, c: q.c, err: q.err, diff: q.a !== undefined ? firstDiff(q.a, q.b) : undefined, x: q.xs.map((x) => show(x).slice(0, opt?.full ? 1e6 : 1500)).join("\n  THEN ") });
  }
  return { programs: s - from, steps: ok, els, skips, bad };
}
window.many = many; window.runOne = run; window.show = show;
window.J = { html, render, L };
