// Random templates (as strings) + abstract values. Converted for jods, for lit.
export const rng = (seed) => { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = (n) => Math.floor(f() * n); f.pick = (a) => a[f.int(a.length)]; f.chance = (p) => f() < p; return f; };

const PRIMS = [null, undefined, false, true, 0, "", 1, 42, 1.5, NaN, "a", "text", " ", "  two  ", "<b>x</b>", "&amp;", "&", "\"q\"", "'", "a\nb", "ü€😀", "null", "false", "0", "jods", "lit$", "-->", "x y", 12345678901234567890n, "</div>", "{{", "${x}", "$&", "$1"];
export const prim = (r) => r.pick(PRIMS);

// contexts
const FLOW = ["div", "span", "p", "b", "i", "section", "ul", "button", "a", "h1", "x-plain", "x-card", "my-El", "DIV", "Span", "label", "details", "dialog"];
const text = (r) => r.chance(0.35) ? "" : r.pick(["t", " ", "\n  ", "hello ", " x", "&amp;", "&lt;b&gt;", "&nbsp;", "a &copy; b", "1 < 2", "a > b", "ü😀", "\"", "'", "=", "/", "&", "`", "x=y", "{}", "$", "--", "]]>", "1<2 ", "jods:", "jods:1", "<!-- C:static -->", "<!--C:a>b-->", "<!--C:\"-->", "<!--C:'-->" ]);

export function makePool(r, opt = {}) {
  let uid = 0;
  const pool = []; // {id, ctx, slots:[{k, name, ...}], js:[], ls:[] }
  const defs = { flow: [], table: [], tbody: [], tr: [], select: [], svg: [], math: [] };
  const build = (ctx) => {
    const t = { id: pool.length, ctx, slots: [], js: [""], ls: [""] };
    const add = (s, l = s) => { t.js[t.js.length - 1] += s; t.ls[t.ls.length - 1] += l; };
    // a slot for both
    const slot = (d) => { t.slots.push(d); t.js.push(""); t.ls.push(""); };
    // a slot only for jods (key)
    const jslot = (d) => { d.jonly = true; t.slots.push(d); t.js.push(""); };
    const child = (c) => slot({ k: "child", ctx: c });
    let first = true;
    const attrs = (tag, c) => {
      const svg = c === "svg", used = new Set();
      const wrapv = (pre, fn, post) => { // quoting
        const q = (pre || post || fn.length > 1 || r.chance(.5)) ? r.pick(["\"", "'"]) : "";
        return q;
      };
      const isFirst = first; first = false;
      let keyed = isFirst ? r.chance(0.5) : r.chance(0.07);
      const n = r.int(4);
      const sp = () => r.pick([" ", " ", "  ", "\n ", "\t"]);
      const doKey = () => { const q = r.pick(["", "\"", "'"]); add(sp() + "key=" + q, ""); jslot({ k: "key" }); add(q, ""); keyed = false; t.keyed ||= isFirst; };
      if (keyed && r.chance(.5)) doKey();
      for (let j = 0; j < n; j++) {
        const kind = r.int(10);
        if (kind < 2) { // static
          const nm = r.pick(["class", "title", "data-s", "ID", "hidden", "data-Q"]); if (used.has(nm.toLowerCase())) continue; used.add(nm.toLowerCase());
          add(sp() + r.pick([`${nm}="s>t"`, `${nm}='a"b'`, `${nm}=u`, `${nm}`, `${nm}=""`, `${nm}="&amp;&lt;"`, `${nm} = "sp"`, `${nm}="it's"`]));
        } else if (kind < 5) { // whole
          const nm = r.pick(svg ? ["viewBox", "d", "class", "stroke-width", "data-a", "preserveAspectRatio", "fill"] : ["class", "title", "data-a", "data-B", "aria-hidden", "ARIA-label", "href", "style", "Title", "tabindex", "id", "data-a.b", "data-a_b", "xml:lang", "role", "x1", "lang"]);
          if (used.has(nm.toLowerCase())) continue; used.add(nm.toLowerCase());
          const q = r.pick(["", "\"", "'"]), eq = r.pick(["=", "=", "=", " = ", "= ", " ="]);
          add(sp() + nm + eq + q); slot({ k: "attr", name: nm }); add(q);
        } else if (kind < 7) { // parts
          const nm = r.pick(svg ? ["transform", "class", "points", "viewBox"] : ["class", "title", "data-p", "style", "href", "aria-hidden", "Data-P2"]);
          if (used.has(nm.toLowerCase())) continue; used.add(nm.toLowerCase());
          const q = r.pick(["\"", "'", "\"", ""]);
          const tx = () => q ? r.pick(["", " ", "a", " b ", "&amp;", ">", "<", "=", "/", ":", ";", "\n", q === "\"" ? "'" : "\"", "$", "é", "jods:"]) : r.pick(["", "a", "-", "/", ".", "&amp;", "b:", "?x=1&amp;y="]);
          const m = 1 + r.int(4), segs = []; for (let z = 0; z <= m; z++) segs.push(tx());
          if (!q && segs[0] === "") segs[0] = "q";
          if (m === 1 && segs[0] === "" && segs[1] === "") segs[0] = "w";
          add(sp() + nm + "=" + q + segs[0]);
          for (let z = 1; z <= m; z++) { slot({ k: "part", name: nm }); add(segs[z]); }
          add(q);
          if (!q) add(" ");
        } else if (kind < 8) {
          const nm = r.pick(["hidden", "disabled", "data-on", "open", "INERT", "contenteditable"]); if (used.has(nm.toLowerCase())) continue; used.add(nm.toLowerCase());
          const q = r.pick(["", "\"", "'"]); add(sp() + "?" + nm + "=" + q); slot({ k: "bool", name: nm }); add(q);
        } else if (kind < 9) {
          const nm = r.pick(["fooBar", "_x", "title", "x-y", "$d", "data", "className", "ABC"]);
          if (used.has("." + nm) || (svg && nm === "className") || (nm === "title" && (used.has("title"))) || (nm === "className" && used.has("class")) || (nm === "tabIndex" && used.has("tabindex"))) continue; used.add("." + nm); if (nm === "title") used.add("title"); if (nm === "className") used.add("class"); if (nm === "tabIndex") used.add("tabindex");
          const q = r.pick(["", "\"", "'"]); add(sp() + "." + nm + "=" + q); slot({ k: "prop", name: nm }); add(q);
        } else {
          const nm = r.pick(["click", "my-event", "Foo", "a:b", "x.y", "DOMThing"]); if (used.has("@" + nm)) continue; used.add("@" + nm);
          const q = r.pick(["", "\"", "'"]); add(sp() + "@" + nm + "=" + q); slot({ k: "event", name: nm }); add(q);
        }
      }
      if (keyed) doKey();
    };
    const open = (tag, c, self) => { add("<" + tag); attrs(tag, c); add(r.pick(["", "", " ", "\n"]) + (self ? " />" : ">")); };
    const close = (tag, opt) => { if (opt && r.chance(.3)) return; add("</" + tag + r.pick(["", "", " "]) + ">"); };
    const flow = (depth, c = "flow") => {
      const n = r.int(4) + (depth === 0 ? 1 : 0);
      for (let j = 0; j < n; j++) {
        const k = r.int(22);
        if (k < 5) add(text(r));
        else if (k < 9) child("flow");
        else if (k < 15 && depth < 4) { const tag = r.pick(FLOW), self = /-/.test(tag) && r.chance(.3); open(tag, c, self); if (self && r.chance(.5)) continue; if (/^(p|a)$/.test(tag)) { if (r.chance(.5)) add("txt "); if (r.chance(.7)) child("flow"); } else flow(depth + 1); close(tag); }
        else if (k === 15 && depth < 4) { open("table", c); table(); close("table"); }
        else if (k === 16 && depth < 4) { open("svg", "svg"); svg(depth + 1); close("svg"); }
        else if (k === 17) { open(r.pick(["br", "hr", "img", "input", "BR"]), c, r.chance(.4)); }
        else if (k === 18) select(c);
        else if (k === 19) raw();
        else if (k === 20 && depth < 4) { open("ul", c); const m = r.int(4); for (let z = 0; z < m; z++) { if (r.chance(.4)) child("flow"); else { open("li", c); flow(depth + 2); close("li", true); } } close("ul"); }
        else if (k === 21 && depth < 4) { if (opt.math) { open("math", "math"); math(depth + 1); close("math"); } }
      }
    };
    const raw = () => {
      const k = r.int(5);
      if (k === 0) { add("<textarea>" + r.pick(["", "x", "\nq", "a < b", "<b>"]) + "</textarea>"); }
      else if (k === 1) { add("<style>" + r.pick(["", ".zz > i { color: red }", "/* <b> */", ".zz{content:\"<\"}"]) + "</style>"); }
      else if (k === 2) { add("<script type=\"text/x\">" + r.pick(["", "if (a<b && c>d) x('</p>')", "// '", "`"]) + "</script>"); }
      else if (k === 3) { add("<template>" + r.pick(["", "<p>in</p>", "<tr><td>x"]) + "</template>"); }
      else { add("<!-- C:" + r.pick(["", "a'b", "a\"b", ">", "<b"]) + " "); slot({ k: "comment" }); add(" -->"); }
      first = first && k === 4;
    };
    const select = (c) => { open("select", c); optgroup(); close("select"); };
    const optgroup = () => { const m = r.int(4); for (let z = 0; z < m; z++) { const k = r.int(4); if (k === 0) child("select"); else { first = false; add("<option"); if (r.chance(.3)) { add(" ?selected="); slot({ k: "bool", name: "selected" }); } if (r.chance(.5)) { add(" value="); slot({ k: "attr", name: "value" }); } add(">"); if (r.chance(.7)) child("text"); else add("o" + z); close("option", true); } } };
    const table = () => { const k = r.int(4); if (k === 0) child("table"); else if (k === 1) { open("tbody", "flow"); tbody(); close("tbody", true); } else if (k === 2) { add(r.pick(["", "\n ", " "])); child("table"); add(r.pick(["", "\n"])); open("tfoot", "flow"); tbody(); close("tfoot", true); } else { open("caption", "flow"); child("flow"); close("caption"); open("tbody", "flow"); tbody(); close("tbody"); } };
    const tbody = () => { const m = r.int(3); for (let z = 0; z < m; z++) { if (r.chance(.5)) child("tbody"); else { open("tr", "flow"); tr(); close("tr", true); } if (r.chance(.3)) add("\n  "); } };
    const tr = () => { const m = r.int(4); for (let z = 0; z < m; z++) { if (r.chance(.4)) child("tr"); else { const tg = r.pick(["td", "th", "TD"]); open(tg, "flow"); if (r.chance(.6)) child("flow"); else add(text(r)); close(tg, true); } } };
    const svg = (depth) => { const n = r.int(4) + (depth === 0 ? 1 : 0); for (let j = 0; j < n; j++) { const k = r.int(8);
      if (k < 2) child("svg"); else if (k < 4) open(r.pick(["circle", "path", "rect", "linearGradient", "use"]), "svg", true); else if (k === 4 && depth < 4) { open("g", "svg"); svg(depth + 1); close("g"); } else if (k === 5) { open("text", "svg"); child("text"); add(text(r).replace(/^<!.*/, "")); close("text"); } else if (k === 6 && depth < 4) { open("foreignObject", "svg"); if (r.chance(.5)) child("flow"); flow(depth + 1); close("foreignObject"); } else { open("title", "svg"); child("text"); close("title"); } } };
    const math = (depth) => { const n = r.int(4) + (depth === 0 ? 1 : 0); for (let j = 0; j < n; j++) { const k = r.int(5); if (k < 2) child("math"); else if (k < 4) { open(r.pick(["mi", "mn", "mo"]), "math"); child("text"); close("mi"); } else if (depth < 4) { open("mrow", "math"); math(depth + 1); close("mrow"); } } };
    if (ctx === "flow") flow(0); else if (ctx === "svg") svg(0); else if (ctx === "math") math(0); else if (ctx === "table") { for (let z = 0; z < 1 + r.int(2); z++) { open("tbody", "flow"); tbody(); close("tbody", true); } } else if (ctx === "tbody") { add(r.pick(["", " ", "\n"])); for (let z = 0; z < 1 + r.int(2); z++) { open("tr", "flow"); tr(); close("tr", true); } } else if (ctx === "tr") { for (let z = 0; z < 1 + r.int(2); z++) { open("td", "flow"); child("flow"); close("td", true); } } else if (ctx === "select") optgroup();
    const freeze = (a) => { a.raw = a.slice(); return a; };
    freeze(t.js); freeze(t.ls);
    // where first element key really is the template's key is decided by jods; does not matter for the DOM
    pool.push(t); defs[ctx].push(t);
    if (r.chance(.15)) { const t2 = { ...t, id: pool.length, js: freeze(t.js.slice()), ls: freeze(t.ls.slice()) }; pool.push(t2); defs[ctx].push(t2); }
    return t;
  };
  for (let i = 0; i < 5; i++) build("flow");
  for (const c of ["table", "tbody", "tbody", "tr", "tr", "select", "svg", "svg"]) build(c);
  if (opt.math) { build("math"); build("math"); }
  return { pool, defs };
}

// ---- abstract values
let nodeId = 0;
export function value(r, pool, s, depth) {
  const D = (ctx) => { const a = pool.defs[ctx]; return a && a.length ? r.pick(a) : null; };
  switch (s.k) {
    case "comment": return { t: "prim", v: r.pick(["a", 1, null]) };
    case "key": return { t: "prim", v: r.pick([1, 2, 3, "a", null, undefined, "1", 0, ""]) };
    case "attr": case "part": if (r.chance(.05)) return { t: "prim", v: [1, 2, r.int(3)] }; return { t: "prim", v: prim(r) };
    case "bool": return { t: "prim", v: prim(r) };
    case "prop": return { t: "prim", v: s.name === "tabIndex" ? r.int(4) : prim(r) };
    case "event": return r.chance(.3) ? { t: "prim", v: r.pick([null, undefined, false]) } : { t: "fn", id: r.int(1000) };
  }
  const k = r();
  if (s.ctx === "text") { return k < .8 ? { t: "prim", v: prim(r) } : { t: "list", items: Array.from({ length: r.int(4) }, () => ({ t: "prim", v: prim(r) })) }; }
  if (k < .3 || depth > 3) return { t: "prim", v: s.ctx === "flow" || s.ctx === "svg" ? prim(r) : r.pick([null, undefined, false, "", true]) };
  if (k < .62) { const d = D(s.ctx); return d ? tpl(r, pool, d, depth + 1) : { t: "prim", v: null }; }
  if (k < .66 && s.ctx === "flow") return { t: "node", id: ++nodeId };
  const n = r.pick([0, 1, 2, 3, 3, 5, 8]);
  return { t: "list", items: fresh(r, pool, s, depth, n) };
}
let keyId = 0;
const item = (r, pool, s, depth, d) => {
  if (d && r.chance(.9)) { const x = tpl(r, pool, d, depth + 1); rekey(x, r.chance(.06) ? r.int(5) : "k" + ++keyId); return x; }
  return value(r, pool, s, depth + 1);
};
const rekey = (x, k) => { x.def.slots.some((s, i) => s.k === "key" && (x.vals[i] = { t: "prim", v: k }, true)); };
const fresh = (r, pool, s, depth, n) => { const a = pool.defs[s.ctx], d = a && a.length && r.chance(.85) ? r.pick(a) : null; return Array.from({ length: n }, () => item(r, pool, s, depth, d)); };
export const tpl = (r, pool, def, depth) => ({ t: "tpl", def, vals: def.slots.map((s) => value(r, pool, s, depth)) });
const dupNodes = (x) => x; // nodes get fresh ids in clones
export function change(r, pool, s, x, depth) {
  if (r.chance(.25)) return x; // the same
  if (r.chance(.25)) return value(r, pool, s, depth);
  if (x.t === "tpl") return { ...x, vals: x.vals.map((v, i) => { const sl = x.def.slots[i]; if (sl.k === "key" && r.chance(.8)) return v; return r.chance(.5) ? v : change(r, pool, sl, v, depth + 1); }) };
  if (x.t === "list") {
    let a = x.items.slice();
    for (let z = r.int(4); z--;) {
      const op = r.int(8);
      if (op === 0) a.reverse();
      else if (op === 1) a.splice(r.int(a.length + 1), 0, ...fresh(r, pool, s, depth, 1 + r.int(2)));
      else if (op === 2 && a.length) a.splice(r.int(a.length), 1 + r.int(2));
      else if (op === 3 && a.length) { const [m] = a.splice(r.int(a.length), 1); a.splice(r.int(a.length + 1), 0, m); }
      else if (op === 4 && a.length) { const i = r.int(a.length); a[i] = change(r, pool, s, a[i], depth + 1); }
      else if (op === 5) a.sort(() => r() - .5);
      else if (op === 6 && a.length > 1) { const i = r.int(a.length), j = r.int(a.length); [a[i], a[j]] = [a[j], a[i]]; }
      else if (op === 7) a = a.filter(() => r.chance(.6));
    }
    return { t: "list", items: a };
  }
  return value(r, pool, s, depth);
}
// the same abstract node at two places is not allowed for lit: later ones win in no defined way
export const nodesOf = (x, out = []) => { if (x.t === "node") out.push(x.id); else if (x.t === "tpl") x.vals.forEach((v) => nodesOf(v, out)); else if (x.t === "list") x.items.forEach((v) => nodesOf(v, out)); return out; };
