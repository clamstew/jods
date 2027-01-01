// HTML of a server: its elements stay, and the page is what jods/html draws
import { html as H, render as R } from "jods-src/html/hydrate";
import { html, render } from "jods-src/html/runtime";
import { rng, makePool, tpl, change, nodesOf } from "./gen.js";
import { ser } from "./fuzz1.js";
const fns = new Map(), fn = (id) => { if (!fns.has(id)) fns.set(id, () => {}); return fns.get(id); };
const conv = (x, h, nm) => x.t === "prim" ? x.v : x.t === "fn" ? fn(x.id) : x.t === "node" ? (nm.has(x.id) || nm.set(x.id, Object.assign(document.createElement("i"), { textContent: "node" + x.id })), nm.get(x.id)) : x.t === "list" ? x.items.map((i) => conv(i, h, nm)) : h(x.def.js, ...x.vals.map((v) => conv(v, h, nm)));
const box = (h = "") => { const d = document.createElement("div"); d.innerHTML = h; document.body.append(d); return d; };
const shape = (n) => [...n.querySelectorAll("*")].map((e) => e.localName + e.parentNode.localName).join();
const clean = (s) => s.replace(/ (title|class|INERT|inert)=""/g, "");
export function one(seed, opt = {}) {
  const r = rng(seed), pool = makePool(r, opt), top = r.pick(pool.defs.flow);
  let x; do x = tpl(r, pool, top, 0); while (new Set(nodesOf(x)).size !== nodesOf(x).length);
  const boxes = []; const B = (h) => { const b = box(h); boxes.push(b); return b; };
  try {
    const s = B(); render(s, conv(x, html, new Map()));
    let code = s.innerHTML; const how = r.int(5); // what a server makes of it
    if (how === 1) code = code.replace(/>([^<]*)</g, (a, t) => ">" + t.replace(/\s+/g, " ") + "<");
    if (how === 2) code = "\n  " + code + "\n";
    if (how === 3) code = code.replace(/<(div|section|span|ul)\b/g, (a) => "<!--ssr-->" + a);
    const same = r.chance(.5); let y = x; if (!same) { do y = { ...x, vals: x.vals.map((v, j) => change(r, pool, x.def.slots[j], v, 0)) }; while (new Set(nodesOf(y)).size !== nodesOf(y).length); }
    const c = B(code), els = [...c.querySelectorAll("*")], iso = shape(c) === shape(s);
    let miss = 0; H.miss = () => miss++;
    try { R(c, conv(y, H, new Map())); } catch (e) { return { seed, err: e.stack.slice(0, 500), code, how, same }; }
    const f = B(); render(f, conv(y, html, new Map()));
    const a = clean(ser(c)), b = clean(ser(f));
    if (a !== b) return { seed, kind: "first", how, same, a, b, code };
    const nodes = nodesOf(x).length;
    const kept = els.filter((e) => c.contains(e)).length;
    if (same && iso && !nodes && how !== 1 && kept !== els.length) return { seed, kind: "not kept", how, kept, of: els.length, code, a: "", b: "" , x };
    // and it goes on
    let z = y; for (let i = 0; i < 3; i++) { do z = { ...z, vals: z.vals.map((v, j) => change(r, pool, z.def.slots[j], v, 0)) }; while (new Set(nodesOf(z)).size !== nodesOf(z).length);
      R(c, conv(z, H, new Map())); R(f, conv(z, html, new Map())); const g = B(); render(g, conv(z, html, new Map())); const q = clean(ser(c)), w = clean(ser(g)); if (q !== w) { const u = clean(ser(f)); return { seed, kind: "later " + i + (u === w ? "" : " (also without a server)"), how, same, a: q, b: w, code }; } }
    return { ok: 1, kept: kept / (els.length || 1), same, miss, iso };
  } finally { for (const b of boxes) b.remove(); }
}
const multi = (s) => /<option[^>]*selected=""[^]*<option[^>]*selected=""/.test(s);
window.many4 = (from, n, opt) => { const bad = [], t = { same: 0, sameKept: 0, sameMiss: 0, other: 0, otherKept: 0 }; const end = performance.now() + (opt?.ms || 45000); let s = from, skip = 0; for (; s < from + n && bad.length < 6 && performance.now() < end; s++) { const q = one(s, opt); if (q.ok) { if (q.same) { t.same++; t.sameKept += q.kept; t.sameMiss += q.miss; if (q.iso) { t.iso = (t.iso || 0) + 1; t.isoMiss = (t.isoMiss || 0) + q.miss; } } else { t.other++; t.otherKept += q.kept; } } else if (q.a && multi(q.a + q.b)) skip++; else { if (q.a !== undefined) { let i = 0; while (i < q.a.length && q.a[i] === q.b[i]) i++; q.a = q.a.slice(Math.max(0, i - 200), i + 200); q.b = q.b.slice(Math.max(0, i - 200), i + 200); } delete q.x; bad.push(q); } } return { programs: s - from, skip, t, bad }; };
const NUL = { t: "prim", v: null };
const smaller = function* (x) { if (x.t === "list") { for (let i = 0; i < x.items.length; i++) yield { ...x, items: x.items.filter((_, j) => j !== i) }; for (let i = 0; i < x.items.length; i++) for (const y of smaller(x.items[i])) yield { ...x, items: x.items.with(i, y) }; }
  else if (x.t === "tpl") { for (let i = 0; i < x.vals.length; i++) if (x.vals[i].v !== null) yield { ...x, vals: x.vals.with(i, NUL) }; for (const v of x.vals) { if (v.t === "tpl") yield v; if (v.t === "list") for (const w of v.items) if (w.t === "tpl") yield w; } for (let i = 0; i < x.vals.length; i++) for (const y of smaller(x.vals[i])) yield { ...x, vals: x.vals.with(i, y) }; } };
const pre = { 0: "", 2: "\n  " };
const lost = (x, how) => { const s = box(); render(s, conv(x, html, new Map())); const c = box(how === 2 ? "\n  " + s.innerHTML + "\n" : how === 3 ? s.innerHTML.replace(/<(div|section|span|ul)\b/g, (a) => "<!--ssr-->" + a) : s.innerHTML), els = [...c.querySelectorAll("*")], iso = shape(c) === shape(s); R(c, conv(x, H, new Map())); const k = els.filter((e) => c.contains(e)).length; s.remove(); c.remove(); return iso && !nodesOf(x).length && k !== els.length; };
window.keep4 = (from, n, hows = [0, 2, 3], max = 4) => { const bad = []; let isoN = 0, s = from; const end = performance.now() + 60000; for (; s < from + n && bad.length < max && performance.now() < end; s++) { const r = rng(s), pool = makePool(r), top = r.pick(pool.defs.flow); let x = tpl(r, pool, top, 0), how = r.pick(hows); if (!lost(x, how)) { isoN++; continue; } for (let again = true; again;) { again = false; for (const y of smaller(x)) if (lost(y, how)) { x = y; again = true; break; } } bad.push({ seed: s, how, x: window.show(x), code: (() => { const q = box(); render(q, conv(x, html, new Map())); return q.innerHTML; })() }); } return { programs: s - from, isoN, bad }; };
