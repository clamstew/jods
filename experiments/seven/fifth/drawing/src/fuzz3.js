// identity: what a row has (focus, caret, text, scroll, details, frame, animation, video) stays when its list changes
import { html, render } from "jods-src/html/runtime";
import { reconcileList } from "jods-src/list/index";
import { JodsElement } from "jods-src/element/index";
import { rng } from "./gen.js";
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
class RowEl extends JodsElement { static props = { k: null }; cnt = 0; onconnect() { this.cnt++; } render({ k }) { return html`<b>${k}</b><input class=in2>`; } }
RowEl.define("row-el");
class RowSh extends JodsElement { static shadow = true; static props = { k: null }; render({ k }) { return html`<input class=in3><b>${k}</b>`; } }
RowSh.define("row-sh");
const style = document.createElement("style"); style.textContent = "@keyframes mv { from { opacity: 0 } to { opacity: 1 } } .an { animation: mv 100s linear } .sc { height: 20px; overflow: auto } .sc div { height: 400px }  .tr { transition: margin-left 100s linear; margin-left: 0 } .tr.on { margin-left: 100px } .box { height: 150px; overflow: auto }"; document.head.append(style);
// kinds of rows: each has the same parts, in other shapes
const parts = (k) => html`<input class=in data-k=${k}><textarea class=ta></textarea><details class=de><summary>s</summary>x</details><div class=sc><div>${k}</div></div><i class=an></i><i class=tr></i>`;
const KINDS = {
  plain: (k, n) => html`<div key=${k} data-row=${k}><input class=in><div class=sc><div>x</div></div><details class=de><summary>s</summary>x</details><i class=an></i><i class=tr></i><textarea class=ta></textarea> ${n}</div>`,
  nested: (k, n) => html`<div key=${k} data-row=${k}>${n % 2 ? html`<u>odd</u>` : ""}<section>${parts(k)}</section>${n}</div>`,
  multi: (k, n) => html`<div key=${k} data-row=${k}><input class=in><textarea class=ta></textarea></div>text ${n}<div data-row2=${k}><details class=de><summary>s</summary>x</details><div class=sc><div>x</div></div><i class=an></i><i class=tr></i></div>`,
  comp: (k, n) => html`<div key=${k} data-row=${k}><row-el .k=${k}></row-el><row-sh .k=${k}></row-sh>${parts(k)}${n}</div>`,
  compTop: (k, n) => html`<row-el key=${k} data-row=${k} .k=${k} title=${n}></row-el>`,
  frame: (k, n) => html`<div key=${k} data-row=${k}><input class=in><iframe class=fr srcdoc="<p>x"></iframe>${n}</div>`,
  innerX: (k, n) => html`<div data-out=${k}>${n}<div key=${k} data-row=${k}><input class=in><div class=sc><div>x</div></div></div></div>`,
};
const q = (row, s) => row.querySelector(s) || (row.nextElementSibling?.dataset.row2 === row.dataset.row ? row.nextElementSibling.querySelector(s) : null);
const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const state = (row) => {
  const o = { row }; const inn = q(row, ".in") || q(row, ".in2"); o.inn = inn; o.text = inn?.value; if (inn) o.sel = [inn.selectionStart, inn.selectionEnd, inn.selectionDirection] + "";
  const ta = q(row, ".ta"); if (ta) { o.ta = ta; o.tav = ta.value; o.tasel = [ta.selectionStart, ta.selectionEnd] + ""; }
  const de = q(row, ".de"); if (de) { o.de = de; o.open = de.open; }
  const sc = q(row, ".sc"); if (sc) { o.sc = sc; o.top = sc.scrollTop; }
  const an = q(row, ".an"); if (an) { const A = an.getAnimations()[0]; o.an = A; o.st = A?.startTime; }
  const tr = q(row, ".tr"); if (tr) { const A = tr.getAnimations()[0]; o.trOn = A; }
  const fr = q(row, ".fr"); if (fr) { o.fr = fr; o.mark = fr.contentWindow?.mark; }
  const sh = row.querySelector("row-sh"); if (sh) { o.sh = sh; o.shv = sh.shadowRoot.querySelector("input")?.value; }
  return o;
};
const touch = (r, row, k) => {
  const inn = q(row, ".in") || q(row, ".in2"); if (inn) { inn.value = "typed-" + k + "-" + r.int(1000); if (r.chance(.6)) inn.setSelectionRange(r.int(4), 4 + r.int(5), r.pick(["forward", "backward"])); }
  const ta = q(row, ".ta"); if (ta) { ta.value = "area\n" + k; ta.setSelectionRange(1, 3); }
  const de = q(row, ".de"); if (de) de.open = r.chance(.6);
  const sc = q(row, ".sc"); if (sc) sc.scrollTop = r.int(300);
  const tr = q(row, ".tr"); if (tr && r.chance(.5)) { tr.classList.toggle("on"); getComputedStyle(tr).marginLeft; }
  const fr = q(row, ".fr"); if (fr?.contentWindow) fr.contentWindow.mark ??= "m" + k;
  const sh = row.querySelector("row-sh"); if (sh) { const i = sh.shadowRoot.querySelector("input"); if (i) i.value = "sh" + k + r.int(9); }
};
export async function run3(seed, steps, only) {
  const r = rng(seed), kind = only || r.pick(Object.keys(KINDS).filter((x) => x !== "innerX")), row = KINDS[kind], mode = r.pick(["one", "two", "groups", "list", "around"]);
  const top = document.createElement("div"); document.body.append(top);
  let host = top; const useShadow = r.chance(.2); if (useShadow) { const s = top.attachShadow({ mode: "open" }); s.adoptedStyleSheets = [sheet]; host = s; }
  let next = 1, keys = Array.from({ length: 1 + r.int(8) }, () => next++), keys2 = [], n = 0;
  const T = {
    one: () => html`<div class=box>${keys.map((k) => row(k, n))}</div>`,
    two: () => html`<p>${n}</p>${keys.map((k) => row(k, n))}<hr>${keys2.map((k) => row(k, n))}<p>${n % 3 ? null : html`<b>x</b>`}</p>`,
    groups: () => { const g = Map.groupBy(keys, (k) => k % 3), o = [...g.keys()]; if (n % 2) o.reverse(); return html`<div>${o.map((x) => html`<section key=${x}><h3>${x}</h3>${g.get(x).map((k) => row(k, n))}</section>`)}</div>`; },
    list: () => html`<div class=box>${keys.length ? null : "empty"}${[html`<h4>head</h4>`, keys.map((k) => row(k, n)), "tail"]}</div>`,
    around: () => html`<div title=${n}>${n}<main>${html`<div class="c${n}">${keys.map((k) => row(k, n))}</div>`}</main></div>`,
  };
  const draw = () => render(host, T[mode]()); draw(); await wait(kind === "frame" ? 30 : 0);
  const find = () => { const m = new Map(); for (const e of host.querySelectorAll("[data-row]")) m.set(+e.dataset.row, e); return m; };
  for (let i = 0; i < steps; i++) {
    const rows = find(); for (const [k, e] of rows) if (r.chance(.6)) touch(r, e, k);
    let foc = null; if (rows.size && r.chance(.75)) { const k = r.pick([...rows.keys()]), e = rows.get(k); foc = r.pick([q(e, ".in") || q(e, ".in2"), q(e, ".ta"), e.querySelector("row-sh")?.shadowRoot.querySelector("input")].filter(Boolean)); foc?.focus({ preventScroll: true }); }
    const focKey = foc && [...rows].find(([k, e]) => e.contains(foc) || e.contains(foc.getRootNode().host) || (e.nextElementSibling?.dataset.row2 === e.dataset.row && e.nextElementSibling.contains(foc)))?.[0];
    const before = new Map([...rows].map(([k, e]) => [k, state(e)])); const boxTop = host.querySelector(".box"); if (boxTop) boxTop.scrollTop = r.int(200); const bt = boxTop?.scrollTop;
    const was = keys.slice() + " | " + keys2, g0 = mode === "groups" ? null : null;
    for (let z = 1 + r.int(3); z--;) {
      const op = r.int(9), a = mode === "two" && r.chance(.4) ? keys2 : keys;
      if (op === 0) a.reverse(); else if (op === 1) a.sort(() => r() - .5); else if (op === 2) a.splice(r.int(a.length + 1), 0, next++); else if (op === 3 && a.length) a.splice(r.int(a.length), 1);
      else if (op === 4 && a.length) { const [m] = a.splice(r.int(a.length), 1); a.splice(r.int(a.length + 1), 0, m); } else if (op === 5 && a.length > 1) { const x = r.int(a.length), y = r.int(a.length); [a[x], a[y]] = [a[y], a[x]]; }
      else if (op === 6) a.sort((x, y) => x - y); else if (op === 7) { const f = a.filter(() => r.chance(.7)); a.length = 0; a.push(...f); } else if (op === 8) n++;
    }
    const had = deep() === foc; const k2 = 0; // which place a key is in, to know when it may be new
    if (window.TRACE && foc) foc.addEventListener('blur', () => console.log('BLUR', i, new Error().stack));
    draw();
    const now = find(), all = [...keys, ...keys2];
    const why = (w) => ({ seed, i, kind, mode, useShadow, was, now: keys + " | " + keys2, n, why: w, had, foc: foc && foc.className + " of " + focKey });
    const order = [...host.querySelectorAll("[data-row]")].map((e) => +e.dataset.row);
    if (mode !== "groups" && order + "" !== all + "") return why("order " + order);
    for (const k of all) {
      const b = before.get(k); if (!b) continue;
      if (mode === "two" && !(was.split(" | ")[0].split(",").includes("" + k) === keys.includes(k))) continue;
      const s = state(now.get(k));
      for (const x in b) if (b[x] !== s[x]) { if (window.NOMOVE && !/^(row|inn|text|ta|tav|de|open|sc|fr|sh|shv)$/.test(x) && k !== focKey) continue; if (x === "st" && b.an === s.an && b.st == null) continue; return why(`${x} of ${k}: ${b[x]} -> ${s[x]}`); }
    }
    if (foc && had && all.includes(focKey) && !(mode === "two") && deep() !== foc) return why("focus lost: " + deep()?.outerHTML.slice(0, 80));
    if (boxTop && host.querySelector(".box") !== boxTop) return why("box is new");
    if (r.chance(.3)) await wait(kind === "frame" ? 20 : 0);
  }
  render(host, html`<i></i>`); top.remove(); return null;
}
const sheet = new CSSStyleSheet(); sheet.replaceSync(style.textContent);
window.run3 = run3; window.many3 = async (from, n, steps, only, ms = 45000) => { const bad = []; const end = performance.now() + ms; let s = from; for (; s < from + n && bad.length < 6 && performance.now() < end; s++) { const q = await run3(s, steps, only); if (q) { bad.push(q); document.body.replaceChildren(); } } return { programs: s - from, bad }; };
