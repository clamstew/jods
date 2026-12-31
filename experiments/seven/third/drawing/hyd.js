// Templates for real pages: tables, selects, textareas, svg, keys, booleans … server HTML = what jods/html draws with the server's values, serialized, disturbed
import { html as H, render } from "jods/html";
import { html as Y } from "jods/html/hydrate";
const R = Symbol.for("jods.render");
let BARE = 0, n = 1; const pick = (m) => (n = (n * 48271) % 2147483647) % m, one = (l) => l[pick(l.length)];
const VAL = ["", "a", "a b", " ", 0, 1, 12, 1.5, null, undefined, true, false, "x<y", "&amp;", "\u00a0", "ä", "a\nb", "-", "1,5", [], ["p", "q"], [1, null, "z"]];
const W = ["", " ", "\n  "];
// Each gives a function (h, v) => result. v() gives the next value
const lit = (s, ...f) => { const t = Object.assign(s, { raw: s }); return (h, v) => h(t, ...f.map((x) => x(h, v))); };
const keyed = (strs, ...f) => { let K; const t = lit(strs, () => K, ...f); return (key) => (h, v) => ((K = key), t(h, v)); }, plain = (strs, ...f) => { const t = lit(strs, ...f); return () => t; };
const val = (h, v) => v(), txt = (h, v) => { const x = v(); return Array.isArray(x) ? x.join() : x; }, fn = () => () => {}, bool = (h, v) => !!v();
const ws = () => one(W);
const many = (row, keyed) => (h, v) => { const c = v(true) % 4, ks = ["k1", "k2", "k3", "k4"], o = v(true); return Array.from({ length: c }, (_, i) => row(ks[(i + o) % 4])(h, v)); };
const maybe = (t) => (h, v) => (v(true) % 2 ? t(h, v) : one2(v));
const one2 = (v) => [null, false, undefined, ""][v(true) % 4];
const cell = () => { const w = ws(); return one([
  () => lit([`<td>`, `</td>`], val), () => lit([`<td class="c">${w}`, `${w}</td>`], val), () => lit([`<td colspan=`, `>`, `</td>`], () => 2, val), () => lit([`<td><b>`, `</b>${w}`, `</td>`], val, val), () => lit([`<th scope="row">`, `: `, `</th>`], val, val),
])(); };
const row = () => { const w = ws(), k = pick(3), c = cell(), d = cell(); return k ? keyed([`<tr key=`, `>${w}<td>`, `</td>${w}`, `</tr>`], val, c) : plain([`<tr>${w}`, `${w}`, `</tr>`], c, d); };
const T = {
  table: () => { const w = ws(), r = row(), r2 = row(); return one([
    () => lit([`<table>${w}<tbody>${w}`, `${w}</tbody>${w}</table>`], many(r)), () => lit([`<table>${w}<thead><tr><th>A</th>${w}<th>`, `</th></tr></thead>${w}<tbody>`, `</tbody></table>`], val, many(r)),
    () => lit([`<table><caption>`, `</caption>${w}<tbody>`, ``, `</tbody></table>`], val, many(r), many(r2)), () => lit([`<table><tbody><tr><td>1</td></tr>`, `<tr><td>end</td></tr></tbody></table>`], many(r)),
    ...[0, 1, 2].map(() => () => (BARE = 1, lit(one([[`<table>${w}`, `${w}</table>`], [`<table>${w}<thead><tr><th>A</th></tr></thead>${w}`, `</table>`], [`<table><caption>c</caption>`, `${w}</table>`]]), many(r)))), () => (BARE = 1, lit([`<table>`, `${w}`, `</table>`], many(r), many(r2))),
    () => lit([`<table><colgroup><col><col></colgroup>`, `${w}<tfoot>${w}<tr><td>`, `</td></tr></tfoot></table>`], (h, v) => [1, 2].slice(v(true) % 2).map(() => bodyT(h, v)), val),
  ])(); },
  select: () => { const w = ws(); return one([
    () => lit([`<select value=`, `>${w}`, `${w}</select>`], (h, v) => one3(v), opts(w)), () => lit([`<select .value=`, `>`, `</select>`], (h, v) => one3(v), opts(w)),
    () => lit([`<select>${w}<option value="">Choose</option>${w}`, `</select>`], (h, v) => ["a", "b"].slice(v(true) % 3).map((o) => optT(h, o, v(true) % 2))), () => lit([`<select><optgroup label=`, `>`, `</optgroup></select>`], txt, opts(w)),
    () => lit([`<select multiple>`, `</select>`], (h, v) => ["a", "b", "c"].map((o) => optT(h, o, v(true) % 2))),
  ])(); },
  textarea: () => one([() => lit([`<textarea value=`, `></textarea>`], txt), () => lit([`<textarea .value=`, `></textarea>`], (h, v) => txt(h, v) ?? ""), () => lit([`<textarea rows="3" value=`, ` placeholder=`, `></textarea>`], txt, txt), () => lit([`<textarea>\nabc</textarea>`])])(),
  input: () => one([() => lit([`<input value=`, `>`], txt), () => lit([`<input value="`, ` `, `">`], txt, txt), () => lit([`<input type="checkbox" ?checked=`, `>`], bool), () => lit([`<input type="checkbox" .checked=`, `>`], bool), () => lit([`<input ?disabled=`, ` .value=`, `/>`], bool, (h, v) => String(txt(h, v) ?? "")), () => lit([`<input type="number" value=`, `>`], (h, v) => v(true) % 9), () => { const nm = pick(1e6); return lit([`<input type="radio" name="r`, `" value="1" ?checked=`, `>`], () => nm, bool); }])(),
  svg: () => { const w = ws(); return one([() => lit([`<svg viewBox="0 0 9 9">${w}`, `${w}<text>`, `</text></svg>`], (h, v) => Array.from({ length: v(true) % 3 }, (_, i) => svgT(h, i, v)), val), () => lit([`<svg><g>`, `</g><title>`, `</title></svg>`], (h, v) => svgT(h, 1, v), val), () => lit([`<svg><foreignObject><p>`, `</p></foreignObject></svg>`], val)])(); },
  attrs: () => one([() => lit([`<a href=`, ` title="`, ` & `, `">`, `</a>`], txt, txt, txt, val), () => lit([`<button aria-pressed=`, ` hidden=`, ` data-x='`, `' @click=`, `>`, `</button>`], bool, bool, txt, fn, val), () => lit([`<div class="a `, `" style="width:`, `px"><p>`, `</p></div>`], txt, () => 5, val), () => lit([`<details ?open=`, `><summary>S`, `</summary>`, `</details>`], bool, val, val)])(),
  list: () => { const w = ws(), k = pick(2), inner = pick(2) ? some(1) : null; const li = k ? keyed([`<li key=`, `>`, `</li>`], inner ?? val) : plain([`<li>`, `</li>${w}`], inner ?? val); return lit([`<ul>${w}`, `${w}</ul>`], many(li)); },
  dl: () => lit([`<dl>`, `</dl>`], many(keyed([`<dt key=`, `>`, `</dt> <dd>`, `</dd>`], val, val))),
  pre: () => one([() => lit([`<pre>\n`, `</pre>`], val), () => lit([`<pre>`, `</pre>`], val), () => lit([`<pre>a\n  b `, `\n</pre>`], val), () => lit([`<p>x<br>`, `<br/>`, `<hr></p>`], val, val)])(),
  keyIn: () => lit([`<div><p key=`, `>`, `</p>!</div>`], (h, v) => v(true) % 2, val),
  text: () => one([() => lit([`Hi `, `, you`], val), () => lit([``, ``], val), () => lit([`<!-- c -->`, ` <i>`, `</i>`], val, val), () => lit([`(`, `/`, `)`], val, val), () => lit([`<b>`, `</b>, <b>`, `</b>`], val, val)])(),
  cond: () => { const a = some(1), b = some(1); return lit([`<section>`, `</section>`], (h, v) => (v(true) % 2 ? a(h, v) : b(h, v))); },
  may: () => { const a = some(1), w = ws(); return lit([`<section>${w}`, `${w}</section>`], maybe(a)); },
  tpl: () => lit([`<div><template><p>in</p></template>`, `</div>`], val),
};
const bodyT = ((s) => (h, v) => h(s, v()))(tag`<tbody><tr><td>${0}</td></tr></tbody>`), optT = ((s) => (h, o, on) => h(s, o, on, o))(tag`<option value=${0} ?selected=${0}>${0}</option>`), svgT = ((s) => (h, i, v) => h(s, i, v()))(tag`<circle r=${0} /><text>${0}</text>`);
function tag(s) { return s; }
const opt1 = tag`<option key=${0} value=${0}>${0}</option>`, opt2 = tag`<option>${0}</option>`;
const opts = (w) => { const k = pick(2); return (h, v) => { const c = v(true) % 2; return ["a", "b", "c", "d"].slice(0, 4 - c).map((o) => (k ? h(opt1, o, o, o.toUpperCase()) : h(opt2, o))); }; };
const one3 = (v) => ["a", "b", "c"][v(true) % 3];
function some(deep = 0) { const c = 1 + pick(deep ? 2 : 3), ks = Object.keys(T).filter((k) => deep < 1 || !/cond|may|list/.test(k)), parts = Array.from({ length: c }, () => T[one(ks)]()), seps = Array.from({ length: c + 1 }, (_, i) => (i && i < c ? one(["", " ", "\n", " and "]) : "")); return lit(seps, ...parts); }
const values = (seed) => { let m = (seed * 7919) % 2147483647 || 1; const p = (k) => (m = (m * 48271) % 2147483647) % k; return (num) => (num ? p(1000) : VAL[p(VAL.length)]); };
const state = (root) => [...root.querySelectorAll("input,select,textarea,details")].map((e) => (e.options ? [...e.options].map((o) => +o.selected).join("") : e.type === "checkbox" || e.type === "radio" ? e.checked : e.value ?? e.open)).join("¦");
const ser = (root) => { // what a server would send: values as attributes
  const c = root.cloneNode(true), a = [...root.querySelectorAll("*")], b = [...c.querySelectorAll("*")];
  a.forEach((e, i) => { const x = b[i]; if (e.localName === "textarea") x.textContent = e.value, x.removeAttribute("value"); else if (e.localName === "select") x.removeAttribute("value"); else if (e.localName === "input") { if (/checkbox|radio/.test(e.type)) x.toggleAttribute("checked", e.checked); else x.setAttribute("value", e.value); } else if (e.localName === "option" && e.closest("select").BOUND) x.toggleAttribute("selected", e.selected); });
  return c.innerHTML.replace(/<textarea([^>]*)>\n/g, "<textarea$1>\n\n").replace(/<pre>\n/g, "<pre>\n\n");
};
const WAYS = [(s) => s, (s) => s.replace(/>\s+</g, "> <"), (s) => s.replace(/=""/g, ""), (s) => s.replace(/="([a-zA-Z0-9]+)"/g, "=$1"), (s) => s.replace(/<(tr|td|li|p|option|div)([ >])/g, "<!-- s --><$1$2"), (s) => s.replace(/<\/(td|th|tr|li|option|dt|dd)>/g, ""), (s) => s.replace(/<tbody>/g, "\n<tbody>\n").replace(/<\/tr>/g, "</tr>\n")];
const flat = (root) => { root.normalize(); // attributes of fields written by the server may be there or not
  root.querySelectorAll("input,textarea,select,option").forEach((e) => { for (const a of ["value", "checked", "selected"]) if (!(e.localName === "option" && a === "value")) e.removeAttribute(a); if (e.localName === "textarea") e.textContent = ""; }); return root; };
const loose = (root) => root.querySelectorAll("*").forEach((e) => ["class", "scope", "viewBox", "rows", "type", "multiple"].forEach((a) => e.removeAttribute(a)));
const attrs = (root) => root.querySelectorAll("*").forEach((e) => { const a = [...e.attributes].sort((x, y) => (x.name < y.name ? -1 : 1)); a.forEach((x) => e.removeAttribute(x.name)); a.forEach((x) => e.setAttribute(x.name, x.value)); });
window.run = ({ from, ms, only }) => {
  const out = [], end = Date.now() + ms; let programs = 0, kept = 0, lost = 0;
  for (let seed = only || from; only ? seed === only : Date.now() < end && out.length < 8; seed++) {
    n = (seed * 48271) % 2147483647 || 1; programs++;
    BARE = 0; const t = some(), v0 = seed * 7 + 1, way = seed % WAYS.length, box = document.createElement("main"); document.body.replaceChildren(box);
    const at = (r) => { const root = document.createElement("main"); try { render(root, t(H, values(r))); } catch (e) { return e; } return root; };
    const first = at(v0); if (first instanceof Error) continue; first.querySelectorAll("select").forEach((e) => { const o = [...e.options]; if (!o.some((x) => x.defaultSelected)) e.BOUND = 1; });
    const sent = WAYS[way](ser(first)); box.innerHTML = sent; const before = [...box.querySelectorAll("*")];
    const say = (m) => out.push(`seed ${seed} way ${way}: ${m}\n   sent ${JSON.stringify(sent)}`);
    try {
      const same = window.TYPE || pick(3) > 0, seq = [same ? v0 : v0 + 1, v0 + 2, v0 + 3, v0]; let ok = 1;
      // twice, and undo: the same again
      if (pick(2)) seq.splice(1, 0, seq[0]);
      const cont = document.createElement("main"); render(cont, t(H, values(v0)));
      const typedAt = [], F = "input,select,textarea"; if (window.TYPE) { const A = [...box.querySelectorAll(F)], B = [...cont.querySelectorAll(F)]; if (A.length !== B.length) { say("fields?"); continue; } A.forEach((e, i) => { if (!pick(2)) return; const what = pick(4), o = pick(9); for (const x of [e, B[i]]) { if (x.options) { if (x.multiple) { const q = x.options[o % x.options.length]; q.selected = !q.selected; } else x.selectedIndex = o % x.options.length; } else if (/checkbox/.test(x.type)) x.checked = !x.checked; else if (/radio/.test(x.type)) x.checked = true; else if (x.localName === "details") x.open = !x.open; else x.value = x.type === "number" ? String(o) : ["typed", "a", "", "a b"][what]; } typedAt.push(e.localName + i); }); if (state(box) !== state(cont)) continue; }
      for (const [i, r] of seq.entries()) {
        t(Y, values(r))[R](box);
        if (!i && same) { const l = before.filter((e) => !box.contains(e)); if (l.length) { lost++; if (!/<template|<pre>/.test(sent) || 1) { ok = 0; say(`${l.length} of ${before.length} elements are new: ${l.slice(0, 3).map((e) => e.outerHTML.slice(0, 60))}\n   now ${box.innerHTML}`); break; } } else kept += before.length; }
        const want = at(r), a = box.cloneNode(true), b = want.cloneNode(true); const sa = state(box); render(cont, t(H, values(r))); const sb = !window.TYPE && sa === state(want) ? sa : state(cont); flat(a); flat(b); if (!same) loose(a), loose(b); [a, b].forEach((x) => x.querySelectorAll("template").forEach((e) => (e.innerHTML = ""))); attrs(a); attrs(b); if (BARE) [a, b].forEach((x) => { x.querySelectorAll("table").forEach((q) => { [...q.children].forEach((c) => c.localName === "tbody" && c.replaceWith(...c.childNodes)); [...q.childNodes].forEach((c) => c.nodeType === 3 && c.remove()); }); });
        if (!window.TYPE && a.innerHTML !== b.innerHTML) { ok = 0; say(`${same ? "same" : "other"} step ${i}\n   is    ${a.innerHTML}\n   right ${b.innerHTML}`); break; }
        if (sa !== sb && (box.innerHTML.match(/"radio"/g) ?? []).length < 2 && (same || !/<section/.test(sent))) { ok = 0; say(`${same ? "same" : "other"} step ${i} FIELDS typed ${typedAt} is ${sa} right ${sb}\n   html ${box.innerHTML}\n   fresh ${want.innerHTML}`); break; }
      }
    } catch (e) { say("ERROR " + e.stack.slice(0, 300)); }
  }
  return [...out, `${programs} programs, ${kept} kept, ${lost} lost, ${out.length} wrong`];
};
