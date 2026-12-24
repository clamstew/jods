// Build-time helpers for the plugins: rewrite a file by its syntax tree, and read the html of a template.
import { createRequire } from "node:module";
export const acorn = createRequire(process.env.LAB_ACORN || "/home/user/jods/package.json")("acorn");
export const parse = (code) => acorn.parse(code, { ecmaVersion: "latest", sourceType: "module" });
const nodes = (node) => Object.entries(node).flatMap(([k, v]) => (k === "parent" ? [] : Array.isArray(v) ? v : [v])).filter((v) => v && typeof v.type === "string").sort((a, b) => a.start - b.start);
/** The source of `node`, where `visit(child, text)` may return other text for a node inside it. */
export const source = (code, node, visit, inside = false) => {
  if (inside) { const own = visit(node); if (own != null) return own; }
  let out = "", at = node.start;
  let last = -1;
  for (const kid of nodes(node)) {
    if (kid.start < at || kid.start === last) continue; // `{ a }` holds the same place twice
    last = kid.start;
    out += code.slice(at, kid.start) + source(code, kid, visit, true); at = kid.end;
  }
  return out + code.slice(at, node.end);
};
export const isHtml = (n) => n.type === "TaggedTemplateExpression" && n.tag.name === "html";
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
/** Tree of a template: { tag, attrs: [name, bits], kids } | { text } | { hole }. Spaces with a line break between tags go away. */
export const readHtml = (strings) => {
  const src = strings.map((s, i) => s + (i < strings.length - 1 ? `\u0001${i}\u0001` : "")).join("");
  const root = { kids: [] }, stack = [root];
  const re = /<\/([\w-]+)\s*>|<!--[\s\S]*?-->|<([\w-]+)((?:\s+[^\s=>/]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]*))?)*)\s*(\/?)>|\u0001(\d+)\u0001|[^<\u0001]+/g;
  let end = 0;
  for (let m; (m = re.exec(src)); ) {
    if (m.index !== end) break;
    end = re.lastIndex;
    const top = stack.at(-1);
    if (m[1]) { if (top.tag !== m[1]) throw new Error(`</${m[1]}> closes <${top.tag}>`); stack.pop(); }
    else if (m[2]) {
      const el = { tag: m[2], attrs: [...m[3].matchAll(/([^\s=>/]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g)].map((a) => [a[1], (a[2] ?? a[3] ?? a[4] ?? "").split(/\u0001(\d+)\u0001/)]), kids: [] };
      top.kids.push(el); if (!m[4] && !VOID.test(m[2])) stack.push(el);
    } else if (m[5]) top.kids.push({ hole: +m[5] });
    else if (!m[0].startsWith("<!--") && !/^\s*\n\s*$/.test(m[0])) top.kids.push({ text: m[0] });
  }
  if (end !== src.length || stack.length > 1) throw new Error("cannot read this html: " + src.slice(end, end + 40));
  // The browser adds <tbody>, so the walk would end in the wrong place.
  const check = (n) => { if (n.tag === "table" && n.kids.some((k) => k.tag === "tr")) throw new Error("write <tbody> between <table> and <tr>"); n.kids?.forEach(check); };
  check(root);
  return root.kids;
};
const has = (k) => k.hole != null || k.attrs?.some(([, b]) => b[1]) || k.kids?.some(has);
const quote = (s) => s.replace(/&(?!#?\w+;)/g, "&amp;").replace(/"/g, "&quot;");
/** The static html, and code that walks to every node with a hole. `on.attr(node, name, bits)` and `on.child(parent, anchor, hole)` return code. */
export const walk = (kids, on) => {
  let n = 0, code = "";
  const names = [];
  const go = (list, parent) => {
    let html = "", at = null; // at: the name of the node before
    const sole = parent !== "f" && list.length === 1 && list[0].hole != null;
    if (sole) { code += on.child(parent, "null", list[0].hole); return ""; }
    const steps = [];
    for (const k of list) steps.push({ k, holes: has(k) });
    let last = steps.findLastIndex((s) => s.holes), path = `${parent}.firstChild`;
    const vars = steps.map((s, i) => {
      if (i > last) return;
      if (i) path = at ? `${at}.nextSibling` : `${path}.nextSibling`;
      at = null;
      if (s.holes) { at = "n" + n++; names.push(`${at}=${path}`); return at; }
    });
    steps.forEach(({ k }, i) => {
      if (k.text != null) html += k.text;
      else if (k.hole != null) { html += "<!---->"; code += on.child(null, vars[i], k.hole); }
      else {
        let attrs = "";
        for (const [name, bits] of k.attrs) if (bits[1]) code += on.attr(vars[i], name, bits); else attrs += ` ${name}` + (bits[0] ? `="${quote(bits[0])}"` : "");
        html += `<${k.tag}${attrs}>` + go(k.kids, vars[i]) + (VOID.test(k.tag) ? "" : `</${k.tag}>`);
      }
    });
    return html;
  };
  const html = go(kids, "f");
  return { html, walk: names.length ? `let ${names.join(",")};` : "", code };
};
