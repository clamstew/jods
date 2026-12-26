// html`...` in the source becomes html("<markup>", ...values). The markup is what the browser parses; what the parser of jods/html
// would look for at run time is written into it here:  :name attribute  .name property  ?name boolean  @name event  *key  <!> content
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
export const root = resolve(process.env.JODS_MAIN || join(import.meta.dirname, "../../../main"));
const need = createRequire(join(root, "package.json"));
export const ts = need("typescript");
const { parseFragment } = await import(join(root, "node_modules/.pnpm/parse5@7.3.0/node_modules/parse5/dist/index.js"));

/** The compiler is not sure: the whole app keeps the parser of jods/html. */
export class Unsure extends Error {
  constructor(message, node) { super(message); this.node = node; }
}
const M = "jHOLE", MARK = new RegExp(M + "(\\d+)_", "g");
const RAW = /^(title|style|script|textarea)$/;

/**
 * The same steps as parse() in src/html/index.ts, but at build time.
 * Gives { markup, holes: [{ kind, name, tag, first, whole }] } with one hole for each value.
 */
export function readTemplate(strings, { whitespace = "collapse" } = {}) {
  const src = strings.reduce((a, b, i) => a + M + (i - 1) + "_" + b), holes = [], tags = [], inside = [""];
  let raw = 0, count = 0, key = -1, pre = 0, last = 0, out = "";
  const text = (t) => (whitespace === "collapse" && !pre ? t.replace(/[ \t\r\n\f]*\n[ \t\r\n\f]*/g, " ").replace(/ {2,}/g, " ") : t);
  const re = new RegExp(`<!--[^]*?-->|<[!?][^>]*>|<(/?[a-z][^\\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|${M}(\\d+)_`, "gi");
  for (const m of src.matchAll(re)) {
    const [all, tag, attrs, hole] = m, at = m.index;
    if (at < raw) { // in a <textarea>, <title>, <style> or <script>
      for (const [, i] of all.matchAll(MARK)) holes[i] = { kind: "raw", tag: tags.at(-1)?.name, at };
      continue;
    }
    out += raw ? src.slice(last, at).replace(MARK, "") : text(src.slice(last, at));
    if (raw) for (const [, i] of src.slice(last, at).matchAll(MARK)) holes[i] ??= { kind: "raw", tag: tags.at(-1)?.name, at };
    raw = 0;
    last = at + all.length;
    if (hole) { holes[hole] = { kind: "content", at }; out += "<!>"; continue; }
    if (!tag) { for (const [, i] of all.matchAll(MARK)) holes[i] = { kind: "comment", at }; continue; }
    const name = tag.toLowerCase(), close = name[0] === "/";
    if (/^\/?(svg|math|foreignobject)$/.test(name) && !attrs.endsWith("/"))
      if (!close) inside.unshift(name);
      else if (name === "/" + inside[0]) inside.shift();
    if (/^\/?pre$/.test(name)) pre = Math.max(0, pre + (close ? -1 : 1));
    if (close) { out += `</${tag.slice(1)}>`; tags.push({ name, at, close: true }); continue; }
    if (name === "textarea" || (RAW.test(name) && !/^[sm]/.test(inside[0]))) { raw = src.toLowerCase().indexOf("</" + name, at); if (raw < 0) raw = src.length; }
    const n = count++, own = [], seen = new Set();
    let code = "", end = attrs.length;
    const info = { name, at, attrs: own, n, svg: /^svg/.test(inside[0]) || name === "svg", close: false };
    tags.push(info);
    for (const a of attrs.matchAll(/([^\s=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]*))?/g)) {
      const [whole, attr, value = ""] = a;
      if (attr.includes(M)) throw new Unsure("a value cannot be an attribute name");
      const place = at + 1 + tag.length + a.index;
      if (!value.includes(M)) {
        if (attr === "/") { code += "/"; info.self = true; continue; }
        const plain = attr.endsWith("/") && !a[2] ? attr.slice(0, -1) : attr;
        own.push({ name: plain, value: value.replace(/^(["'])([^]*)\1$/, "$2"), static: true, at: place });
        code += " " + whole.replace(/\s*=\s*/, "=");
        continue;
      }
      const slash = /^["']/.test(value) ? "" : /\/?$/.exec(value)[0], bits = value.replace(/^["']|["']$|\/$/g, "").split(MARK);
      const ids = bits.filter((_, i) => i % 2).map(Number), one = bits.join("") === "" + ids[0], isKey = /^key$/i.test(attr);
      const kind = isKey && one ? "key" : { ".": "property", "?": "boolean", "@": "event" }[attr[0]] || "attribute", bare = /attribute|key/.test(kind) ? attr : attr.slice(1);
      own.push({ name: bare, kind, ids, one, at: place });
      ids.forEach((i) => (holes[i] = { kind, name: bare, tag: name, el: info, one, first: !n, at: place }));
      if (isKey && ids.length < 2 && !n) { key = ids[0]; code += slash; continue; }
      if (!one && kind !== "attribute") throw new Unsure(`${attr} takes one value and no text`);
      const sign = { attribute: ":", property: ".", boolean: "?", event: "@", key: "*" }[kind] + bare.replace(/[A-Z]/g, "^$&").toLowerCase();
      if (seen.has(sign)) throw new Unsure(`<${name}> has ${attr} twice`);
      seen.add(sign);
      code += " " + sign + (one ? "" : `="${bits.map((b, i) => (i % 2 ? "\v" : b.replace(/"/g, "&quot;"))).join("")}"`) + slash;
    }
    if (name === "template" && src.slice(at).includes(M)) throw new Unsure("<template> with values");
    out += `<${tag}${code}>`;
  }
  const rest = src.slice(last);
  for (const [, i] of rest.matchAll(MARK)) holes[i] ??= { kind: "raw", at: last };
  out += raw ? rest.replace(MARK, "") : text(rest);
  return { markup: out, holes, tags, key };
}

/** Does the browser find the holes in the order of the values? Not when tags are nested wrongly and the browser repairs that. */
export function sameOrder({ markup, holes, key }) {
  const want = holes.flatMap((h, i) => (i === key || h.kind === "raw" || h.kind === "comment" ? [] : h.kind === "content" ? "<!>" : h.name.toLowerCase().replace(/\^/g, ""))), got = [];
  const walk = (node) => {
    if (node.nodeName === "#comment") got.push("<!>");
    for (const { name, value } of node.attrs || []) if (/^[:.?@*]/.test(name)) for (let i = Math.max(1, value.split("\v").length - 1); i--; ) got.push(name.slice(1).replace(/\^/g, ""));
    (node.childNodes || []).forEach(walk);
  };
  walk(parseFragment(markup));
  return want.join() === got.join();
}

/** Can this be run earlier, or not at all, without a difference? */
export const isPure = (n) => {
  while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n)) n = n.expression;
  return ts.isIdentifier(n) || ts.isLiteralExpression(n) || n.kind === ts.SyntaxKind.ThisKeyword || (ts.isPropertyAccessExpression(n) && isPure(n.expression)) || (ts.isElementAccessExpression(n) && isPure(n.expression) && isPure(n.argumentExpression)) || (ts.isTemplateExpression(n) && n.templateSpans.every((s) => isPure(s.expression)));
};
export const partsOf = (tagged) => {
  const t = tagged.template;
  return ts.isTemplateExpression(t) ? { strings: [t.head, ...t.templateSpans.map((s) => s.literal)], values: t.templateSpans.map((s) => s.expression) } : { strings: [t], values: [] };
};

/** Edits html`...` in `out`, a MagicString. used: markups of the whole app, so that two places never share one. */
export function writeTemplate(tagged, out, sf, used, options) {
  const { strings, values } = partsOf(tagged), texts = strings.map((s) => s.text), tpl = readTemplate(texts, options);
  if (!sameOrder(tpl)) throw new Unsure("tags are nested in a way that the browser repairs", tagged);
  tpl.holes.forEach((h, i) => { if (/raw|comment/.test(h.kind) && !isPure(values[i])) throw new Unsure("a value that is not shown", tagged); });
  // Two templates that look the same are two templates: changing between them makes new elements.
  let markup = (tpl.key >= 0 ? "*" : "") + tpl.markup;
  while (used.has(markup)) markup += "</>"; // the browser reads nothing here
  used.add(markup);
  const end = tagged.template.getEnd(), sep = (from, to, text) => (from < to ? out.overwrite(from, to, text) : out.appendLeft(from, text));
  const spans = ts.isTemplateExpression(tagged.template) ? tagged.template.templateSpans : [];
  const keep = tpl.holes.map((h, i) => !/raw|comment/.test(h.kind) && i), first = tpl.key;
  if (first > 0 && !isPure(values[first])) throw new Unsure("key=${...} calls something, and is not the first value", tagged);
  const comma = (e) => ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.CommaToken;
  let text = JSON.stringify(markup);
  if (first > 0) text += ", " + values[first].getText(sf);
  // from the end of the tag to the first value, then between the values
  let from = tagged.tag.getEnd();
  out.appendLeft(from, "(" + text);
  let open = from;
  spans.forEach((s, i) => {
    const skip = keep[i] === false || (i === first && first > 0), start = s.expression.getFullStart(), stop = s.literal.getStart(sf);
    if (skip) return;
    out.overwrite(open, start, ", " + (comma(s.expression) ? "(" : ""));
    if (comma(s.expression)) out.appendLeft(stop, ")");
    open = stop;
  });
  out.overwrite(open, end, (options.more ? ", " + options.more.join(", ") : "") + ")");
  return tpl;
}

/**
 * The other way: each template becomes code that finds its nodes and sets them. Larger for each template, without a loop over parts.
 * kinds(value): "text" when it can only be a text or number. Gives the text of the call, and the constant in front of the file.
 */
export function writeCode(tagged, out, sf, name, kinds, options) {
  const { strings, values } = partsOf(tagged), tpl = readTemplate(strings.map((s) => s.text), options);
  if (/<(svg|math)\b/i.test(tpl.markup)) throw new Unsure("svg", tagged);
  if (!sameOrder(tpl)) throw new Unsure("tags are nested in a way that the browser repairs", tagged);
  let markup = tpl.markup;
  if (markup.startsWith("<!>")) markup = "<!>" + markup; // so that it never starts with a hole
  const lead = markup !== tpl.markup, nodes = [], order = tpl.holes.map((h, i) => i).filter((i) => i !== tpl.key && !/raw|comment/.test(tpl.holes[i].kind));
  // Where is each hole? The same tree as in the browser.
  const root = parseFragment(markup), clean = [];
  let seen = 0;
  const walk = (node, path) => {
    if (node.nodeName === "#comment" && !(lead && !seen++ && path === "0")) nodes.push(path);
    for (const { name, value } of node.attrs || []) if (/^[:.?@*]/.test(name)) for (let i = Math.max(1, value.split("\v").length - 1); i--; ) nodes.push(path);
    (node.childNodes || []).forEach((c, i) => walk(c, (path ? path + "," : "") + i));
  };
  walk(root, "");
  if (nodes.length !== order.length) throw new Unsure("holes", tagged);
  markup = markup.replace(/ [:.?@][^\s=>"]+(="[^"]*\v[^"]*")?/g, "").replace(/ \*key/g, "");
  if (tpl.holes.some((h, i) => h.kind === "key" && i !== tpl.key)) throw new Unsure("key inside", tagged);
  // Code that walks from node to node
  const names = new Map([["", "r"]]), steps = [], reach = (path) => {
    if (names.has(path)) return names.get(path);
    const at = path.split(",").map(Number), last = at.pop();
    let from, code;
    for (let i = last - 1; i >= 0 && !from; i--) if (names.has([...at, i].join())) (from = names.get([...at, i].join())), (code = ".nextSibling".repeat(last - i));
    if (!from) (from = reach(at.join())), (code = ".firstChild" + ".nextSibling".repeat(last));
    const id = "abcdefghijklmnopqstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"[steps.length] ?? "x" + steps.length;
    steps.push(`${id}=${from}${code}`); names.set(path, id);
    return id;
  };
  const list = [], set = [], at = new Map(), slot = (path, own) => { const key = path + (own ? "!" : ""); if (!at.has(key)) at.set(key, list.push(reach(path)) - 1); return at.get(key); };
  const uses = new Set(), late = [], events = [];
  for (let p = 0; p < order.length; p++) {
    const i = order[p], h = tpl.holes[i], q = JSON.stringify(h.name), n = `n[${slot(nodes[p], h.kind === "content")}]`, diff = `(f||v[${p}]!==o[${p}])&&`;
    const use = (x) => (uses.add(x), x);
    if (h.kind === "content") set.push(kinds(values[i]) === "text" ? `${diff}${use("$text")}(${n},v[${p}])` : `${diff}${use("$kid")}(n,${slot(nodes[p], true)},v[${p}],o[${p}])`);
    else if (h.kind === "attribute" && !h.one) {
      const bits = strings.map((s) => s.text), a = h.el.attrs.find((a) => a.ids?.includes(i)), k = a.ids.indexOf(i);
      if (k) continue;
      const parts = [], raw = /="([^"]*\v[^"]*)"/g; const texts = [...tpl.markup.matchAll(/ :([^\s=>"]+)="([^"]*\v[^"]*)"/g)].filter((m) => m[1] === h.name.replace(/[A-Z]/g, "^$&").toLowerCase());
      const mine = texts[tpl.holes.slice(0, i).filter((x, j) => x.kind === "attribute" && !x.one && x.name === h.name && x.el !== h.el && tpl.holes[j - 1]?.el !== x.el).length][2].replace(/&quot;/g, '"').split("\v");
      mine.forEach((t, j) => { if (t) parts.push(JSON.stringify(t)); if (j < mine.length - 1) parts.push(`v[${p + j}]`); });
      set.push(`(f||${a.ids.map((_, j) => `v[${p + j}]!==o[${p + j}]`).join("||")})&&${use("$attr")}(${n},${q},${use("$all")}(${parts.join()}))`);
    } else if (h.kind === "attribute") { if (h.name === "value" && /^(input|textarea|select)$/.test(h.tag)) late.push(`${diff}${use("$field")}(${n},v[${p}],o[${p}],f)`); else set.push(`${diff}${use("$attr")}(${n},${q},v[${p}])`); }
    else if (h.kind === "boolean") { if (/^(checked|selected)$/.test(h.name)) set.push(`${diff}${use("$check")}(${n},${q},v[${p}],o[${p}],f)`); else set.push(`${diff}${use("$attr")}(${n},${q},!!v[${p}])`); }
    else if (h.kind === "event") events.push(`${use("$on")}(${n},${q},i,${p})`);
    else late.push(`${use("$prop")}(${n},${q},v[${p}],o[${p}],f)`);
  }
  if (events.length) late.push(`f&&(${events.join()})`);
  const code = `const ${name}=/*#__PURE__*/$c(${JSON.stringify(markup)},r=>{${steps.length ? `const ${steps.join()};` : ""}return[${list.join()}]},(n,v,o,f,i)=>{${[...set, ...late].join(";")}});`;
  uses.add("$c");
  const key = tpl.key >= 0;
  if (key) uses.add("$k");
  // The call
  const end = tagged.template.getEnd(), spans = ts.isTemplateExpression(tagged.template) ? tagged.template.templateSpans : [];
  if (key && tpl.key > 0 && !isPure(values[tpl.key])) throw new Unsure("key order", tagged);
  out.overwrite(tagged.tag.getStart(sf), tagged.tag.getEnd(), key ? "$k" : "html");
  let open = tagged.tag.getEnd();
  out.appendLeft(open, "(" + (key && tpl.key > 0 ? values[tpl.key].getText(sf) + ", " + name : key ? "" : name));
  spans.forEach((s, i) => {
    if (!order.includes(i) && !(i === tpl.key && i === 0)) return;
    out.overwrite(open, s.expression.getFullStart(), i === tpl.key ? "" : ", ");
    open = s.literal.getStart(sf);
    if (i === tpl.key) out.appendLeft(open, ", " + name);
  });
  out.overwrite(open, end, (options.more ? ", " + options.more.join(", ") : "") + ")");
  return { tpl, code, uses };
}
