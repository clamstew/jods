// Random templates and random data. After each change the DOM has to be what a drawing from nothing gives, while what
// has the same key (or the same place) stays the same node. Works in jsdom and in a browser: run({ html, render, … }, seed)
export function random(seed) {
  let a = seed | 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n) => Math.floor(next() * n);
  return { next, upTo, one: (list) => list[upTo(list.length)], chance: (p) => next() < p };
}

const VALUES = ["", "a", "a b", " ", "<b>x</b>", "&amp;", "\"'", "0", 0, 1, -0, NaN, 1.5, null, undefined, true, false, 12n, "<!--", "-->", "jods:0_", "\n", "é", "</p>", "javascript:alert(1)"];
const TEXTS = ["", " ", "\n  ", "a", "x y", "&lt;", "&nbsp;", "1", "=", "\"", "'", "<!-- note -->", "<!-- <b> -->", "a = b", "}", "$"];
const KEYS = [1, 2, 3, 4, 5, "1", "a", "b", 0, "", NaN, true, false, "long key"];

/** A pool of templates. Each is one call site: { strings, kinds, ns } */
function makePool(r, opts) {
  const pool = { html: [], svg: [], tr: [], option: [] };
  const attr = (kinds, add, hole, tag) => {
    const quote = r.one(["", '"', "'"]);
    const what = r.upTo(12);
    const name = r.one(["title", "class", "data-a", "lang", "aria-label", "aria-hidden", "style"]);
    if (what < 3) { add(` ${name}=${quote}`); hole("attr"); add(quote); }
    else if (what < 5) { add(` ${r.one(["class", "title", "data-b"])}="${r.one(["", "p ", "x-"])}`); hole("attr"); add(r.one(["", " ", "-"])); if (r.chance(0.6)) hole("attr"); add(r.one(["", " q"]) + '"'); }
    else if (what < 7) { add(` ?${r.one(["hidden", "data-on", "inert"])}=${quote}`); hole("attr"); add(quote); }
    else if (what < 9) { add(` .${r.one(["fooBar", "barFoo"])}=${quote}`); hole("prop"); add(quote); }
    else if (what < 11) { add(` @${r.one(["click", "my-event", "Mixed"])}=${quote}`); hole("event"); add(quote); }
    else add(` data-s="${r.one(["1", ">", "'", "a>b", "<i>"])}"`);
  };
  const build = (ns, deep) => {
    const strings = [""], kinds = [];
    const add = (t) => void (strings[strings.length - 1] += t);
    const hole = (k) => void (kinds.push(k), strings.push(""));
    let elements = 0;
    const attrs = (tag, top) => {
      const used = new Set();
      if (top) { add(" data-u="); hole("uid"); }
      for (let n = r.upTo(opts.small ? 2 : 3); n--; ) {
        const s0 = strings.slice(), k0 = kinds.slice();
        attr(kinds, add, hole, tag);
        // No name twice: the parser drops the second one
        const txt = strings.slice(s0.length - 1).join("${}").slice(s0[s0.length - 1].length);
        const name = txt.match(/^\s*([^=\s]+)=/)[1].toLowerCase();
        if (used.has(name)) { strings.length = 0; strings.push(...s0); kinds.length = 0; kinds.push(...k0); }
        used.add(name);
      }
    };
    const fill = (d, ns) => {
      for (let n = 1 + r.upTo(opts.small ? 2 : 4); n--; ) {
        const what = r.upTo(20);
        if (what < 5) add(r.one(TEXTS));
        else if (what < 11 || d > (opts.small ? 1 : 3)) hole(ns === "svg" ? "svgchild" : "child");
        else if (ns === "svg") {
          if (r.chance(0.2)) { add("<foreignObject"); attrs("fo"); add(">"); fill(d + 1, "html"); add("</foreignObject>"); }
          else { const t = r.one(["g", "text", "title"]); add(`<${t}`); attrs(t); add(">"); fill(d + 1, "svg"); add(`</${t}>`); }
        } else if (what < 15) {
          const t = r.one(["b", "i", "span", "div"]);
          add(`<${t}`);
          const inner = !!elements && r.chance(0.12);
          if (inner) { add(" key="); hole("key"); }
          elements++;
          attrs(t);
          add(">");
          fill(d + 1, "html");
          add(`</${t}>`);
        } else if (what === 15) { add("<svg>"); elements++; fill(d + 1, "svg"); add("</svg>"); }
        else if (what === 16) { add("<table><tbody>"); elements++; hole("rows"); add("</tbody></table>"); }
        else if (what === 17) { add("<input"); elements++; const f = r.upTo(4); if (f === 0) { add(" value="); hole("text"); } else if (f === 1) { add(" .value="); hole("text"); } else if (f === 2) { add(" type=checkbox ?checked="); hole("attr"); } else { add(" type=checkbox .checked="); hole("bool"); } add(r.one([">", "/>", " />"])); }
        else if (what === 18) { add("<select"); elements++; add(">"); hole("options"); add("</select>"); }
        else if (what === 19) { const f = r.upTo(2); add(`<textarea ${f ? "." : ""}value=`); hole("text"); add("></textarea>"); elements++; }
      }
    };
    if (ns === "tr") { add("<tr"); attrs("tr", true); add("><td>"); elements++; hole("child"); add("</td><td>"); if (r.chance(0.5)) hole("child"); add("</td></tr>"); }
    else if (ns === "option") { add("<option value="); hole("text"); add(" ?selected="); hole("chosen"); add(">"); hole("optext"); add("</option>"); }
    else if (ns === "svg") { const t = r.one(["g", "text"]); add(`<${t}`); attrs(t, true); add(">"); elements++; fill(2, "svg"); add(`</${t}>`); if (r.chance(0.3)) hole("svgchild"); }
    else {
      const shape = r.upTo(10);
      if (shape < 6) { const t = r.one(["p", "li", "section", "x-plain", "article"].filter((t) => opts.components || t !== "x-plain")); add(`<${t}`); attrs(t, true); add(">"); elements++; fill(1, "html"); add(`</${t === "p" ? "p" : t}>`); }
      else if (shape < 8) { hole("child"); add(r.one(["", " ", "-"])); if (r.chance(0.6)) { add("<u"); attrs("u", true); add(">"); elements++; hole("child"); add("</u>"); } if (r.chance(0.6)) hole("child"); }
      else if (shape < 9) { add(r.one(TEXTS)); if (r.chance(0.5)) hole("child"); }
      else fill(1, "html");
    }
    Object.defineProperty(strings, "raw", { value: strings.slice() });
    return { strings, kinds, ns, keyed: null };
  };
  // Whether the first element gets a key is a choice of the call site
  const withKey = (t) => {
    const at = t.strings.findIndex((s, i) => t.kinds[i] === "uid");
    if (at < 0) return t;
    const strings = [...t.strings.slice(0, at), t.strings[at].replace(/ data-u=$/, " key="), " data-u=", ...t.strings.slice(at + 1)];
    Object.defineProperty(strings, "raw", { value: strings.slice() });
    return { ...t, strings, kinds: [...t.kinds.slice(0, at), "key", ...t.kinds.slice(at)], keyed: true };
  };
  for (const ns of ["html", "svg", "tr", "option"]) for (let n = ns === "html" ? (opts.small ? 3 : 6) : 2; n--; ) {
    let t = build(ns, 0);
    if (ns !== "option" && r.chance(0.6)) t = withKey(t);
    pool[ns].push(t);
  }
  return pool;
}

let uids = 0;
/** The state behind a page: a tree of { t: template, v: a state for each hole, uid }. */
function makeState(r, pool, opts, ids) {
  const node = (ns, deep, t = r.one(pool[ns])) => ({ t, uid: ++uids, v: t.kinds.map((k) => value(k, deep + 1, t)) });
  const list = (ns, deep) => {
    const keyed = r.chance(0.7), dup = r.chance(0.06);
    const ts = pool[ns].filter((t) => !!t.keyed === keyed);
    const use = ts.length ? ts : pool[ns];
    const rows = [];
    for (let n = r.upTo(5); n--; ) rows.push(row(ns, deep, use, rows, dup));
    return { k: "list", ns, rows, use, dup, deep, chosen: r.upTo(6) };
  };
  const row = (ns, deep, use, rows, dup) => {
    const n = node(ns, deep, r.one(use));
    if (n.t.keyed) {
      let free = KEYS.filter((k) => dup || !rows.some((x) => x.t.keyed && Object.is(keyOf(x), k)));
      if (!free.length) free = ["k" + ++uids];
      setKey(n, r.one(free));
    }
    return n;
  };
  const child = (ns, deep) => {
    const what = deep > (opts.small ? 3 : 5) ? r.upTo(4) : r.upTo(10);
    if (what < 5) return { k: "val", v: r.one(VALUES) };
    if (what < 7) return { k: "one", n: node(ns, deep) };
    if (what < 9) return list(ns, deep);
    return r.chance(0.5) && ns === "html" ? { k: "app", id: ids.take(r) } : { k: "mix", ns, list: Array.from({ length: r.upTo(4) }, () => child(ns, deep + 1)) };
  };
  const value = (kind, deep, t) => {
    if (kind === "uid") return { k: "uid" };
    if (kind === "chosen") return { k: "chosen" };
    if (kind === "key") return { k: "key", v: r.one(KEYS) };
    if (kind === "attr") return { k: "val", v: r.one(VALUES) };
    if (kind === "prop") return { k: "val", v: r.one(["", "a", "ltr", "rtl", "b c"]) };
    if (kind === "bool") return { k: "val", v: r.chance(0.5) };
    if (kind === "text") return { k: "val", v: r.one(["", "a", "b", "abc", 1, 12, "<i>", null].slice(0, 7)) };
    if (kind === "optext") return { k: "val", v: r.one(["a", "b", "c"]) };
    if (kind === "event") return { k: "event", v: r.chance(0.8) ? ++uids : r.one([null, undefined, false]) };
    if (kind === "rows") return list("tr", deep);
    if (kind === "options") return list("option", deep);
    return child(kind === "svgchild" ? "svg" : "html", deep);
  };
  const keyOf = (n) => n.v[n.t.kinds.indexOf("key")].v;
  const setKey = (n, k) => void (n.v[n.t.kinds.indexOf("key")] = { k: "key", v: k });
  /** Everything in it is another one from now on. */
  const renew = (n) => {
    n.uid = ++uids;
    n.v.forEach(renewValue);
  };
  const renewValue = (s) => {
    if (s.k === "one") renew(s.n);
    if (s.k === "list") s.rows.forEach(renew);
    if (s.k === "mix") s.list.forEach(renewValue);
  };
  const release = (s) => {
    if (s.k === "app") ids.free(s.id);
    if (s.k === "one") s.n.v.forEach(release);
    if (s.k === "list") s.rows.forEach((n) => n.v.forEach(release));
    if (s.k === "mix") s.list.forEach(release);
  };
  const change = (n, deep, p) => {
    n.v.forEach((s, i) => {
      const kind = n.t.kinds[i];
      if (s.k === "uid" || s.k === "chosen") return;
      if (s.k === "key") {
        // The first one of a row is changed by its list. A new one further inside makes that element again.
        if ((!n.t.keyed || i !== n.t.kinds.indexOf("key")) && r.chance(p / 2)) { n.v[i] = value(kind); n.v.forEach(renewValue); }
        return;
      }
      if (s.k === "val" || s.k === "event" || s.k === "app") {
        if (r.chance(p)) { release(s); n.v[i] = value(kind, deep + 1, n.t); }
        return;
      }
      if (r.chance(p / 4)) { release(s); n.v[i] = value(kind, deep + 1, n.t); return; }
      changeIn(s, deep + 1, p);
    });
  };
  const changeIn = (s, deep, p) => {
    if (s.k === "one") {
      if (r.chance(p / 3)) { s.n.v.forEach(release); s.n = node(s.n.t.ns, deep); }
      else change(s.n, deep, p);
    } else if (s.k === "mix") {
      // Places matter here: what is not a list of keyed rows is new when the places move
      const before = s.list.length;
      if (r.chance(p)) {
        const at = r.upTo(s.list.length + 1);
        if (r.chance(0.5)) s.list.splice(at, 0, child(s.ns, deep + 1)); else s.list.splice(at, 1).forEach(release);
        s.list.forEach(renewValue);
      } else s.list.forEach((x) => (x.k === "val" ? r.chance(p) && (x.v = r.one(VALUES)) : changeIn(x, deep + 1, p)));
      s.list.forEach(renewValue);
    } else if (s.k === "list") {
      const { rows } = s, was = rows.slice();
      if (r.chance(p * 1.5)) for (let n = 1 + r.upTo(3); n--; ) {
        const what = r.upTo(9), at = r.upTo(rows.length + 1);
        if (what < 3) rows.splice(at, 0, row(s.ns, deep, s.use, rows, s.dup));
        else if (what < 5) rows.splice(at, 1).forEach((n) => n.v.forEach(release));
        else if (what === 5) rows.reverse();
        else if (what === 6) rows.sort(() => r.next() - 0.5);
        else if (what === 7 && rows.length) rows.splice(r.upTo(rows.length), 0, rows.splice(r.upTo(rows.length), 1)[0]);
        else if (rows[at]?.t.keyed && !s.dup) { const x = rows[at]; const free = KEYS.filter((k) => !rows.some((x) => x.t.keyed && Object.is(keyOf(x), k))); if (free.length) { setKey(x, r.one(free)); renew(x); } }
      }
      // A row without a key belongs to its place
      if (rows.some((n) => !n.t.keyed || keyOf(n) == null) || s.dup) {
        if (rows.length !== was.length || rows.some((n, i) => n !== was[i])) rows.forEach((n, i) => (n !== was[i] || s.dup || rows.some((x) => x.t.keyed)) && renew(n));
      }
      // 0 and -0, or two keys that are one for a Map
      rows.forEach((n) => change(n, deep, p));
      if (s.ns === "option" && r.chance(p)) s.chosen = r.upTo(6);
    }
  };
  // The first is the page
  const root = node("html", 0);
  return { root, change: (p) => change(root, 0, p) };
}

/** What the app gives to html`…`. page: its own nodes and its log of events */
function view(html, n, page, chosen) {
  const of = (s, kind) => {
    switch (s.k) {
      case "uid": return "";
      case "key": case "val": return s.v;
      case "event": return typeof s.v === "number" ? () => void page.log.push(s.v) : s.v;
      case "one": return view(html, s.n, page);
      case "list": return s.rows.map((x, i) => view(html, x, page, i === s.chosen % s.rows.length));
      case "mix": return s.list.map((x) => of(x));
      case "app": return page.node(s.id);
    }
  };
  return html(n.t.strings, ...n.v.map((s, i) => (s.k === "uid" ? n.uid : s.k === "chosen" ? chosen : of(s, n.t.kinds[i]))));
}

/** The data of a page, to read */
export const dump = (n, all, in_ = "") => {
  const show = (s) => s.k === "one" ? dump(s.n, all, in_ + "  ") : s.k === "list" ? "[" + s.rows.map((x) => dump(x, all, in_ + "  ")).join("") + `] chosen ${s.chosen}` : s.k === "mix" ? "mix[" + s.list.map(show).join(", ") + "]" : s.k === "app" ? "app" + s.id : s.k === "uid" ? "u" : s.k === "event" ? "f" + s.v : typeof s.v === "bigint" ? s.v + "n" : Object.is(s.v, -0) ? "-0" : typeof s.v === "string" ? JSON.stringify(s.v) : String(s.v);
  const i = all.indexOf(n.t);
  return `\n${in_}#${i < 0 ? all.push(n.t) - 1 : i} u${n.uid}(${n.v.map(show).join(", ")})`;
};
const templatesOf = (n, all = new Set()) => {
  all.add(n.t);
  const go = (s) => { if (s.k === "one") templatesOf(s.n, all); if (s.k === "list") s.rows.forEach((x) => templatesOf(x, all)); if (s.k === "mix") s.list.forEach(go); };
  n.v.forEach(go);
  return [...all].map((t) => t.strings.map((x, i) => x + (t.kinds[i] ? "${" + t.kinds[i] + "}" : "")).join(""));
};
/** All elements, one after the other, with what is not in the HTML. */
const PROPS = ["value", "checked", "selected", "fooBar", "barFoo", "hidden", "selectedIndex"];
const canon = (el) => {
  let out = "", text = "";
  const flush = () => { if (text) out += JSON.stringify(text).replace(/</g, "\\u003c"); text = ""; };
  for (let c = el.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 3) text += c.data;
    else if (c.nodeType === 8) { flush(); out += `<!--${c.data}-->`; }
    else { flush(); out += `<${c.localName}${[...c.attributes].map((x) => ` ${x.name}=${JSON.stringify(x.value)}`).sort().join("")}>${canon(c)}</>`; }
  }
  flush();
  return out;
};
function differ(a, b) {
  const x = canon(a), y = canon(b);
  if (x !== y) {
    const m = x, w = y;
    let i = 0;
    while (m[i] === w[i]) i++;
    return `HTML: is …${m.slice(Math.max(0, i - 90), i + 60)}…\n      right is …${w.slice(Math.max(0, i - 90), i + 60)}…`;
  }
  const p = a.querySelectorAll("*"), q = b.querySelectorAll("*");
  for (let i = 0; i < p.length; i++) {
    if (p[i].namespaceURI !== q[i].namespaceURI) return `namespace of ${p[i].localName}`;
    for (const k of PROPS) if (!Object.is(p[i][k], q[i][k])) return `.${k} of <${p[i].localName}> ${p[i].outerHTML}: is ${String(p[i][k])}, right is ${String(q[i][k])}`;
  }
}
const listen = (root, page) => {
  page.log = [];
  root.querySelectorAll("*").forEach((el) => ["click", "my-event", "Mixed"].forEach((t) => el.dispatchEvent(new Event(t))));
  return page.log.join();
};
const pageOf = (name) => {
  const nodes = new Map();
  return { log: [], node(id) {
    if (!nodes.has(id)) {
      const el = document.createElement("em");
      el.textContent = "app" + id;
      nodes.set(id, el);
    }
    return nodes.get(id);
  } };
};
const uidsOf = (root) => new Map([...root.querySelectorAll("[data-u]")].map((el) => [el.getAttribute("data-u"), el]));

/** One program. Gives nothing when all is right, or what is wrong. */
export function program(j, seed, opts = {}) {
  const r = random(seed), pool = makePool(r, opts);
  const used = new Set(), ids = { take(r) { let id = r.upTo(6); while (used.has(id)) id++; used.add(id); return id; }, free(id) { used.delete(id); } };
  uids = 0;
  const state = makeState(r, pool, opts, ids), mine = pageOf("mine");
  const root = document.createElement("main");
  if (opts.attach) document.body.append(root);
  const out = { steps: 0, kept: 0 }, all = [];
  let was = "";
  try {
    let before = new Map();
    for (let step = 0; step < (opts.steps || 8); step++) {
      if (step) state.change(r.one([0.05, 0.2, 0.5]));
      const say = (what) => ({ ...out, wrong: `seed ${seed}, step ${step}: ${what}`, size: root.innerHTML.length + 50 * step, html: root.innerHTML, data: "BEFORE" + was + "\nNOW" + dump(state.root, all), used: all.map((t, i) => "#" + i + " " + t.strings.map((x, i) => x + (t.kinds[i] ? "${" + t.kinds[i] + "}" : "")).join("")) });
      const fresh = document.createElement("main"), other = pageOf("fresh");
      let failed, failed2;
      try { j.render(root, view(j.html, state.root, mine)); } catch (e) { failed = e; }
      try { j.render(fresh, view(j.html, state.root, other)); } catch (e) { failed2 = e; }
      if (failed || failed2) {
        if (String(failed) === String(failed2)) return { ...out, both: String(failed) };
        return say(`error ${failed?.stack || failed2?.stack}`);
      }
      out.steps++;
      const wrong = differ(root, fresh);
      if (wrong) return say(wrong);
      const a = listen(root, mine), b = listen(fresh, other);
      if (a !== b) return say(`events: is ${a}, right is ${b}`);
      const now = uidsOf(root);
      for (const [uid, el] of now) {
        const old = before.get(uid);
        if (old && old !== el) return say(`<${el.localName} data-u=${uid}> is another node than before: ${root.innerHTML}`);
        if (old) out.kept++;
      }
      before = now;
      was = dump(state.root, all);
    }
  } finally {
    root.remove();
  }
  return out;
}
