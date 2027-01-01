// every kind of value in every kind of place, every change from one to another; and errors in the middle
import { html, render } from "jods-src/html/runtime";
import * as L from "lit-html";
import { rng } from "./gen.js";
import { ser } from "./fuzz1.js";
const boom = { toString() { throw new Error("boom"); } };
class PE extends HTMLElement { #v = null; get nul() { return this.#v; } set nul(v) { if (v === boom) throw new Error("setter"); this.#v = v; } #s = ""; get str() { return this.#s; } set str(v) { this.#s = "" + v; } get up() { return this._u; } set up(v) { this._u = typeof v === "string" ? v.toUpperCase() : v; } }
customElements.define("p-e", PE);
const f1 = () => (log += 1), f2 = () => (log += 2); let log = "";
const V = { undefined: undefined, null: null, NaN: NaN, zero: 0, one: 1, false: false, true: true, empty: "", a: "a", b: "b", sp: " ", obj: { a: 1 }, obj2: { toString: () => "own" }, arr0: [], arr: ["a", "b"], arrn: [null, "a", undefined, false], nest: [[1], [[2, null]]], date: new Date(0), big: 10n, f1, f2, sym: Symbol("x"), boom, tpl: "TPL", tpls: "TPLS", node: "NODE", map: new Map([[1, 2]]), url: new URL("http://x.test/"), strobj: new String("so"), nul0: Object.create(null), neg: -1, inf: Infinity };
const T = (s) => { s.raw = s; return s; };
const inner = T(["<u>in</u>"]), item = T(["<i>", "</i>"]);
const P = { // place: [strings, the property or attribute that is checked]
  text: [["<p>", "</p>"]], text2: [["<p>a ", " b</p>"]], top: [["", ""]], table: [["<table>", "</table>"]], svgtext: [["<svg><text>", "</text></svg>"]],
  attr: [["<p title=", "></p>"], "attr"], attrq: [["<p data-x=\"", "\"></p>"], "attr"], aria: [["<p aria-hidden=", "></p>"], "attr"], cls: [["<p class=", "></p>"], "attr"], part: [["<p class=\"a ", " b\"></p>"], "part"], hid: [["<p hidden=", "></p>"], "attr"], href: [["<a href=", "></a>"], "attr"],
  bool: [["<p ?hidden=", "></p>"], "bool"], chk: [["<input type=checkbox ?checked=", ">"], "bool"], opt: [["<select><option>1<option ?selected=", ">2</select>"], "bool"],
  propFree: [["<p .foo=", "></p>"], "prop"], propTitle: [["<p .title=", "></p>"], "prop"], propHidden: [["<p .hidden=", "></p>"], "prop"], propCls: [["<p .className=", "></p>"], "prop"], propHtml: [["<p .innerHTML=", "></p>"], "prop"], propText: [["<p .textContent=", "></p>"], "prop"], propNul: [["<p-e .nul=", "></p-e>"], "prop"], propStr: [["<p-e .str=", "></p-e>"], "prop"], propUp: [["<p-e .up=", "></p-e>"], "prop"], propTab: [["<p .tabIndex=", "></p>"], "prop"], propChk: [["<input type=checkbox .checked=", ">"], "prop"], propHref: [["<a .href=", "></a>"], "prop"], propStyle: [["<p .style=", "></p>"], "prop"],
  val: [["<input .value=", ">"], "value"], valAttr: [["<input value=", ">"], "attr"], ta: [["<textarea value=", "></textarea>"], "ta"], taProp: [["<textarea .value=", "></textarea>"], "value"], num: [["<input type=number .value=", ">"], "value"], sel: [["<select .value=", "><option>a<option>b<option>1</select>"], "selvalue"], selAttr: [["<select value=", "><option>a<option>b<option>1</select>"], "selattr"],
  ev: [["<p @click=", "></p>"], "event"], pev: [["<form @submit=", "></form>"], "event"],
};
for (const k in P) P[k][0] = T(P[k][0]);
const jv = (v, k) => v === "TPL" ? html(inner) : v === "TPLS" ? [html(item, 1), "x", html(item, "y")] : v === "NODE" ? Object.assign(document.createElement("em"), { textContent: "n" }) : v;
const lv = (v, k) => {
  const c = (x) => x == null || typeof x === "boolean" ? L.nothing : Array.isArray(x) ? x.map(c) : typeof x === "object" && !x.nodeType ? String(x) : x; // jods: an object in a text is its text
  if (!k) return v === "TPL" ? L.html(inner) : v === "TPLS" ? [L.html(item, 1), "x", L.html(item, "y")] : v === "NODE" ? jv(v) : c(v);
  if (k === "attr" || k === "ta" || k === "selattr") return v == null ? L.nothing : typeof v === "boolean" ? v ? "" : L.nothing : v;
  if (k === "part") return v == null || v === false ? "" : "" + v;
  if (k === "event") return typeof v === "function" ? v : null;
  if (k === "value" || k === "selvalue") return v ?? "";
  return v;
};
const live = (el) => { const all = {}; for (const e of el.querySelectorAll("*")) for (const p of ["value", "checked", "selected", "selectedIndex", "foo", "title", "hidden", "nul", "str", "up", "tabIndex", "href", "defaultValue"]) { let v = e[p]; if (v !== undefined) all[e.localName + "." + p] = typeof v === "symbol" ? "symbol" : typeof v === "object" && v ? Object.prototype.toString.call(v) + Object.keys(V).find((k) => V[k] === v) : typeof v === "function" ? "f" + (v === f1) : typeof v === "string" ? "s:" + v : String(v); } return all; };
const see = (el, lit) => { log = ""; el.firstElementChild?.dispatchEvent(new Event("click", {})); el.firstElementChild?.localName === "form" && el.firstElementChild.dispatchEvent(new Event("submit")); return ser(el, lit).replace(/ \.[^ >]*=(?:"[^"]*"|[^ >]*)/g, "") + JSON.stringify(live(el)) + log; };
const box = () => { const d = document.createElement("div"); document.body.append(d); return d; };
const attempt = (fn) => { try { fn(); } catch (e) { return e.message; } };
export function matrix() {
  const out = {}; let n = 0;
  const note = (k, x) => { (out[k] ||= []).push(x); };
  for (const p in P) {
    const [s, k] = P[p], ls = k === "bool" ? s : s;
    const names = Object.keys(V).filter((v) => !(k && ["tpl", "tpls", "node"].includes(v)));
    const freshJ = {}, err = {};
    for (const v of names) { // first render
      const a = box(), b = box();
      err[v] = attempt(() => render(a, html(s, jv(V[v], k))));
      const el = attempt(() => { L.render(L.html(ls, lv(V[v], k)), b); if (k === "ta") { b.firstElementChild.defaultValue = b.firstElementChild.getAttribute("value") ?? ""; } if (k === "selvalue") { b.firstElementChild.value = lv(V[v], k); } if (k === "selattr") b.firstElementChild.value = b.firstElementChild.getAttribute("value") ?? ""; });
      freshJ[v] = err[v] ? null : see(a); n++;
      if (!!err[v] !== !!el) note("throws only in one", `${p} ${v}: jods ${err[v]} | lit ${el}`);
      else if (!el && freshJ[v] !== see(b, 1)) note("first", `${p} ${v}\n   J ${freshJ[v]}\n   L ${see(b, 1)}`);
      a.remove(); b.remove();
    }
    for (const v1 of names) for (const v2 of names) for (const v3 of [null, "one"]) { // v1 -> v2, and v1 -> one -> v2
      const a = box(), seq = v3 ? [v1, v3, v2] : [v1, v2];
      let e; for (const v of seq) { e = attempt(() => render(a, html(s, jv(V[v], k)))); n++; }
      if (!!e !== !!err[v2]) note("change throws", `${p} ${seq}: ${e} | first: ${err[v2]}`);
      else if (!e && see(a) !== freshJ[v2]) note("change", `${p} ${seq}\n   J ${see(a)}\n   F ${freshJ[v2]}`);
      a.remove();
    }
  }
  return { n, out };
}
// several places in one template with random values, some of which throw; each good render must look like a fresh one
export function errors(from, count) {
  const bad = []; let n = 0, threw = 0;
  const keys = Object.keys(P).filter((k) => !/^(propTab|propHref)$/.test(k)), names = Object.keys(V).filter((v) => v !== "node");
  for (let seed = from; seed < from + count && bad.length < 6; seed++) {
    const r = rng(seed), m = 2 + r.int(4), ps = Array.from({ length: m }, () => r.pick(keys)).filter((k) => k !== "table");
    const mk = () => { const t = [""]; for (const p of ps) { t[t.length - 1] += P[p][0][0]; t.push(P[p][0][1]); } return T(t); };
    const outer = mk(), row = mk(), rowKey = T([row[0].replace(/^<([\w-]+)/, "<$1 key="), ...row.slice(0)].map((x, i, a) => i === 0 ? row[0].match(/^<[\w-]+/)?.[0] + " key=" : i === 1 ? row[0].replace(/^<[\w-]+/, "") : x));
    const keyed = /^</.test(row[0]);
    const pickV = (p, bad) => { const k = P[p][1]; for (;;) { const v = r.pick(names); if (k && /^tpl/.test(v)) continue; const w = V[v]; if (!bad && (v === "sym" || v === "boom" || v === "nul0")) continue; return w; } };
    const val = (p, b) => ({ p, v: pickV(p, b) });
    const state = (b) => ({ top: ps.map((p) => val(p, b)), rows: Array.from({ length: r.int(4) }, (_, i) => ({ k: r.int(6), vs: ps.map((p) => val(p, b && r.chance(.3))) })) });
    const wrap = T(["<main>", "<section>", "</section>", "</main>"]);
    const draw = (x) => html(wrap, html(outer, ...x.top.map((q) => jv(q.v, P[q.p][1]))), x.rows.map((w) => keyed ? html(rowKey, w.k, ...w.vs.map((q) => jv(q.v, P[q.p][1]))) : html(row, ...w.vs.map((q) => jv(q.v, P[q.p][1])))), "end");
    const a = box(); const hist = [];
    for (let i = 0; i < 8; i++) {
      const b = r.chance(.45), x = r.chance(.3) && hist.length ? hist[r.int(hist.length)] : state(b); hist.push(x);
      const e = attempt(() => render(a, draw(x))); n++;
      const c = box(), e2 = attempt(() => render(c, draw(x)));
      if (e) threw++;
      if (!!e !== !!e2 && !(e2 && !e)) { bad.push({ seed, i, why: "throws: " + e + " | fresh: " + e2, ps }); break; }
      if (!e && !e2 && see2(a) !== see2(c)) { bad.push({ seed, i, why: "other", ps, J: diff(see2(a), see2(c)), vs: JSON.stringify(hist.map((h) => [h.top.map((q) => name(q.v)), h.rows.map((w) => [w.k, ...w.vs.map((q) => name(q.v))])])) }); c.remove(); break; }
      c.remove();
    }
    a.remove();
  }
  return { n, threw, bad };
}
const name = (v) => Object.keys(V).find((k) => Object.is(V[k], v));
const see2 = (el) => ser(el) + [...el.querySelectorAll("*")].map((e) => { log = ""; if (e.localName === "p" || e.localName === "form") e.dispatchEvent(new Event(e.localName === "p" ? "click" : "submit")); const q = e.parentNode; return Object.entries((() => { const w = document.createElement("x"); return live({ querySelectorAll: () => [e] }); })()).join() + log; }).join("\n");
const diff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return [a.slice(Math.max(0, i - 120), i + 120), b.slice(Math.max(0, i - 120), i + 120)]; };
window.matrix = matrix; window.errors = errors;
