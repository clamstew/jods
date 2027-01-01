// trees of components whose hooks write to the store, call render(), take themselves away: at the end the page is what a new page draws
import { html, render } from "jods-src/html/runtime"; import { JodsElement, define, ancestor } from "jods-src/element/index"; import { store } from "jods-src/index";
import { rng } from "./gen.js";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let quiet = false, r, s, budget = 0, log = [];
const act = (who) => { // something a hook does
  if (quiet || budget <= 0 || !r.chance(.25)) return; budget--; const k = r.int(9), t = r.pick(s.items) ; log.push(who + k);
  if (k === 0) s.n++; else if (k === 1 && t) t.n++; else if (k === 2 && t) s.items.splice(s.items.indexOf(t), 1); else if (k === 3) s.items.push(mk()); else if (k === 4) s.flag = !s.flag; else if (k === 5 && s.items.length > 1) s.items.reverse(); else if (k === 6) s.sel = t?.id; else if (k === 7 && t) t.kids.push(mk(1)); else if (k === 8 && t?.kids.length) t.kids.shift();
};
let id = 0; const mk = (leaf) => ({ id: ++id, n: 0, kids: leaf ? [] : Array.from({ length: r.int(3) }, () => ({ id: ++id, n: 0, kids: [] })) });
class Base extends JodsElement { onconnect() { act("c"); } ondisconnect() { act("d"); } }
class XItem extends Base { static props = { item: null, sel: false }; render({ item, sel }) { act("r"); return html`<b class="${sel ? "on" : ""} i${item?.n}">${item?.id}:${item?.n}:${s.n}</b>${item?.kids.map((k) => html`<x-kid key=${k.id} .item=${k} .top=${item}></x-kid>`)}`; } onrender() { act("o"); } }
class XKid extends Base { static shadow = true; static props = { item: null, top: null }; render({ item, top }) { return html`<i>${item.id}-${item.n}-${top.kids.length}</i>${s.flag && html`<u>flag</u>`}<slot></slot>`; } onrender() { act("k"); } }
class XSum extends Base { render() { const t = s.items.reduce((a, x) => a + x.n + x.kids.length, 0); return html`<em>${t}</em>${s.sel && s.items.some((x) => x.id === s.sel) ? html`<x-item .item=${s.items.find((x) => x.id === s.sel)} .sel=${true}></x-item>` : "none"}`; } }
const APPS = [
  () => html`<h1>${s.n}</h1>${s.items.map((x) => html`<x-item key=${x.id} .item=${x} .sel=${x.id === s.sel}></x-item>`)}<x-sum></x-sum>${s.flag ? html`<x-sum></x-sum>` : null}`,
  () => html`<ul>${s.items.map((x, i) => html`<li key=${x.id}>${i}<x-item .item=${x} .sel=${x.id === s.sel}></x-item>${s.flag ? html`<p>${s.n}</p>` : ""}</li>`)}</ul><x-sum></x-sum>`,
  () => s.flag ? html`<section>${s.items.map((x) => html`<x-item .item=${x}></x-item>`)}</section>` : html`<main><x-sum></x-sum>${s.items.filter((x) => x.n % 2).map((x) => html`<x-item key=${x.id} .item=${x}></x-item>`)}</main>`,
  () => html`<x-wrap .list=${s.items} .k=${s.n}></x-wrap>`,
  () => html`<div>${s.items.map((x) => html`<div key=${x.id % 3}><x-kid key=${x.id} .item=${x} .top=${x}>${x.n}${x.kids.map((k) => html`<x-kid .item=${k} .top=${x}></x-kid>`)}</x-kid></div>`)}</div>`,
];
class XWrap extends Base { static props = { list: [], k: 0 }; render({ list, k }) { return html`<p>${k}</p>${list.map((x) => html`<x-item key=${x.id} .item=${x}></x-item><hr>`)}${list.length}`; } }
let app = 0; class XApp extends Base { render() { act("a"); return APPS[app](); } onrender() { act("b"); } }
for (const [t, c] of [["x-item", XItem], ["x-kid", XKid], ["x-sum", XSum], ["x-wrap", XWrap], ["x-app", XApp]]) c.define(t);
const see = (n) => [...n.childNodes].map((c) => c.nodeType === 3 ? c.data : c.nodeType === 1 ? `<${c.localName} ${c.getAttribute("class") || ""}>${c.shadowRoot ? "{" + see(c.shadowRoot) + "}" : ""}${see(c)}</>` : "<!>").join("");
const norm = (x) => x.replace(/\s+/g, " ");
async function run6(seed, steps) {
  r = rng(seed); id = 0; log = []; app = r.int(APPS.length); quiet = true; s = store({ n: 0, items: Array.from({ length: r.int(5) }, () => mk()), flag: r.chance(.5), sel: null }); quiet = false; budget = 1;
  const errs = [], ce = console.error; console.error = (e) => errs.push(String(e.stack || e).slice(0, 600)); const a = document.createElement("x-app"); document.body.append(a);
  try { for (let i = 0; i < steps; i++) {
    for (let z = r.int(4); z--;) { const k = r.int(12), t = r.pick(s.items); log.push("s" + k);
      if (k === 0) s.n++; else if (k === 1 && t) t.n++; else if (k === 2) s.items.push(mk()); else if (k === 3 && t) s.items.splice(s.items.indexOf(t), 1); else if (k === 4) s.items.sort(() => r() - .5); else if (k === 5) s.flag = !s.flag; else if (k === 6) s.sel = t?.id; else if (k === 7) s.items = s.items.filter((x) => x.n % 2 === 0); else if (k === 8 && t) t.kids = [mk(1), ...t.kids]; else if (k === 9) { a.remove(); if (r.chance(.5)) await null; document.body.append(a); } else if (k === 10 && t) { const c = { ...t, n: t.n + 1, kids: [...t.kids] }; s.items[s.items.indexOf(t)] = c; } else if (k === 11) { app = r.int(APPS.length); a.update(); } }
    if (r.chance(.2)) { await null; } budget = 1; for (let q = 0; q < 3; q++) await wait(0);
    budget = 0; await wait(0); await wait(0); // everything has settled
    quiet = true; const f = document.createElement("x-app"); document.body.append(f); await wait(0); const x = norm(see(a)), y = norm(see(f)); f.remove(); await wait(0); quiet = false;
    if (errs.length) return { seed, i, app, why: "error " + errs[0], log: log.slice(-20).join(" ") };
    if (x !== y) { let j = 0; while (x[j] === y[j]) j++; return { seed, i, app, why: "other than a new page", page: x.slice(Math.max(0, j - 100), j + 100), fresh: y.slice(Math.max(0, j - 100), j + 100), log: log.slice(-20).join(" ") }; }
  } return null; } finally { console.error = ce; quiet = true; a.remove(); await wait(0); }
}
window.many6 = async (from, n, steps) => { const bad = []; const end = performance.now() + 20000; let q = from; for (; q < from + n && bad.length < 5 && performance.now() < end; q++) { let x; try { x = await run6(q, steps); } catch (e) { x = { seed: q, threw: e.stack.slice(0, 400) }; } if (x) bad.push(x); } return { programs: q - from, bad }; };
