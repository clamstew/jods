// components: attributes and properties, before and after define, moved, cloned, adopted; next to a plain model
import { html, render } from "jods-src/html/runtime"; import * as HY from "jods-src/html/hydrate";
import { JodsElement, define } from "jods-src/element/index"; import { store } from "jods-src/index";
import { rng } from "./gen.js";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let uid = 0;
const DEF = { str: "d", num: 7, yes: false, maxItems: 3, obj: null };
const ATTR = { str: "str", num: "num", yes: "yes", "max-items": "maxItems" };
const co = (k, a) => { const d = DEF[k]; if (typeof d === "boolean") return a !== null; if (a === null) return d; if (typeof d === "number") return a.trim() === "" || isNaN(a) ? d : +a; return a; };
export async function run5(seed, steps) {
  const r = rng(seed), tag = "c-" + ++uid, shadow = r.chance(.4), H = r.chance(.3) ? HY.html : html, shared = store({ n: 0 });
  const log = [];
  const cls = class extends JodsElement { static props = { ...DEF }; static shadow = shadow; on = 0; off = 0; sig = null;
    onconnect() { this.on++; this.sig = this.signal; if (this.sig.aborted) log.push("signal is aborted at connect"); } ondisconnect() { this.off++; if (this.sig.aborted) log.push("aborted before ondisconnect"); }
    render({ str, num, yes, maxItems, obj }) { if (obj?.bad) throw new Error("bad"); return H`<b>${str}</b>|<i>${num}</i>|${yes}|${maxItems}|${obj ? html`<u>${obj.x}</u>` : "-"}|${shared.n}`; } };
  const fr = document.createElement("iframe"); document.body.append(fr); const doc2 = fr.contentDocument, inert = document.implementation.createHTMLDocument("x");
  const places = [document.body.appendChild(document.createElement("div")), document.body.appendChild(document.createElement("div")), doc2.body.appendChild(doc2.createElement("div")), inert.body.appendChild(inert.createElement("div")), document.createElement("div")];
  const tpl = document.createElement("template");
  let defined = false; const els = []; // { el, m: model of the props, up: upgraded, bad }
  const err = console.error; let errors = 0; console.error = () => errors++;
  const live = (e) => e.el.isConnected && e.el.ownerDocument.defaultView;
  const upg = (e) => { if (!e.up && defined && live(e) && e.el.ownerDocument === document) { e.up = true; for (const k in e.own) e.m[k] = e.own[k]; } };
  const from = (el, src) => { const e = { el, m: { ...DEF }, own: {}, up: false }; for (const a in ATTR) if (el.hasAttribute(a)) e.m[ATTR[a]] = co(ATTR[a], el.getAttribute(a)); e.seen = {}; for (const a in ATTR) e.seen[a] = el.hasAttribute(a); els.push(e); return e; };
  const hist = [];
  try {
    for (let i = 0; i < steps; i++) {
      for (let z = 1 + r.int(4); z--;) {
        const e = els.length ? r.pick(els) : null, op = r.int(16); hist.push(op + (e ? "#" + els.indexOf(e) : ""));
        if ((op === 0 || !e) && els.length < 5) { // made
          const k = r.int(4), at = r.pick(["", ' str="a"', ' num="5"', ' num="x" yes', ' max-items="9"', ' yes str=""']);
          let el; if (k === 0) { el = document.createElement(tag); if (defined) { const x = from(el); x.up = true; } else from(el); }
          else if (k === 1) { const p = r.pick(places.slice(0, 2)); const d = document.createElement("div"); d.innerHTML = `<${tag}${at}>kid</${tag}>`; el = d.firstChild; const x = from(el); x.up = defined; p.append(el); }
          else if (k === 2) { tpl.innerHTML = `<${tag}${at}></${tag}>`; el = tpl.content.firstChild.cloneNode(true); from(el); r.pick(places.slice(0, 2)).append(el); }
          else { tpl.innerHTML = `<${tag}${at}></${tag}>`; el = document.importNode(tpl.content, true).firstChild; const x = from(el); x.up = defined; }
        } else if (!e) continue;
        else if (op === 1 && !defined && r.chance(.6)) { cls.define(tag); defined = true; }
        else if (op <= 4) { const a = r.pick(Object.keys(ATTR)), k = ATTR[a]; if (r.chance(.3)) { e.el.removeAttribute(a); if (e.up || !(k in e.own)) { if (e.had?.[a] !== undefined || true) { /* only when it was there */ } } sync(e, a, k, null); } else { const v = r.pick(["1", "zz", "", "0", "-2.5", " "]); const before = e.el.getAttribute(a); e.el.setAttribute(a, v); sync(e, a, k, v, before); } }
        else if (op <= 7) { const k = r.pick(Object.keys(DEF)), v = k === "obj" ? r.pick([null, { x: r.int(9) }, { bad: 1 }, { x: "q" }]) : typeof DEF[k] === "boolean" ? r.chance(.5) : typeof DEF[k] === "number" ? r.int(20) : r.pick(["p", "", "qq"]); e.el[k] = v; if (e.up) e.m[k] = v; else e.own[k] = v; }
        else if (op <= 10) r.pick(places).append(e.el);
        else if (op === 11) e.el.remove();
        else if (op === 12) { const p = e.el.parentNode; if (p) { e.el.remove(); p.append(e.el); } }
        else if (op === 13 && els.length < 5) { const c = e.el.cloneNode(r.chance(.7)); const x = from(c); x.up = defined && c.ownerDocument.defaultView === window; r.pick(places.slice(0, 2)).append(c); }
        else if (op === 14) shared.n++;
        else if (op === 15 && e.el.parentNode) { const q = document.createElement("section"); e.el.parentNode.append(q); q.append(e.el); }
        for (const x of els) { upg(x); } // upgraded when it comes into the page
      }
      if (r.chance(.7)) await wait(0); else { await null; await null; }
      await wait(0);
      for (const [j, e] of els.entries()) {
        upg(e);
        if (log.length) return { seed, i, why: log.join(), hist: hist.join(" ") };
        if (!e.up) { if (e.el instanceof cls && e.el.isConnected) return { seed, i, why: "upgraded, but the model says no", hist: hist.join(" ") }; continue; }
        for (const k in DEF) if (!Object.is(e.el[k], e.m[k]) ) return { seed, i, j, why: `prop ${k}: ${JSON.stringify(e.el[k])}, model ${JSON.stringify(e.m[k])}`, html: e.el.outerHTML.slice(0, 200), hist: hist.join(" ") };
        const con = e.el.isConnected;
        if (e.el.on - e.el.off !== +con) return { seed, i, j, why: `connected ${con} but on ${e.el.on} off ${e.el.off}`, hist: hist.join(" ") };
        if (e.el.sig && e.el.sig.aborted === con) return { seed, i, j, why: "signal", hist: hist.join(" ") };
        if (con && !e.m.obj?.bad) { const m = e.m, want = `<b>${m.str}</b>|<i>${m.num}</i>||${m.maxItems}|${m.obj ? `<u>${m.obj.x}</u>` : "-"}|${shared.n}`, got = e.el.root.innerHTML; if (got !== want) return { seed, i, j, why: "page: " + got + "\n   want " + want, hist: hist.join(" "), shadow }; }
      }
    }
    return null;
  } finally { console.error = err; for (const p of places) p.remove?.(); fr.remove(); }
  function sync(e, a, k, v, before) { if (!e.up) { // attributes are read when it is upgraded
      e.m[k] = co(k, e.el.getAttribute(a)); } else if (v !== null || e.last?.[a] !== null) { if (v === null && !(e.seen?.[a])) { e.m[k] = e.m[k]; } else e.m[k] = co(k, v); } (e.seen ||= {})[a] = v !== null; }
}
window.many5 = async (from, n, steps) => { const bad = []; const end = performance.now() + 20000; let s = from; for (; s < from + n && bad.length < 6 && performance.now() < end; s++) { let q; try { q = await run5(s, steps); } catch (e) { q = { seed: s, threw: e.stack.slice(0, 500) }; } if (q) bad.push(q); } return { programs: s - from, bad }; };
