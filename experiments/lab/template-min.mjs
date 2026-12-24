// Sketch of a build step: makes the text of html`...` shorter. As a Vite plugin: plugins: [templates()]
const BLOCK = /^(address|article|aside|blockquote|body|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|legend|li|main|nav|ol|optgroup|option|p|section|select|summary|table|tbody|td|tfoot|th|thead|tr|ul)$/i;
const HOLE = "\0";
/** The static strings of one template, shorter. `blocks: false` keeps one space everywhere, for pages that show blocks in a line. */
export const minify = (strings, { blocks = true } = {}) => {
  const src = strings.join(HOLE), out = [];
  // Comments, tags with their attributes, holes and text.
  const parts = src.match(/<!--[^]*?-->|<\/?[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>|\0|[^<\0]+|</gi) || [];
  let keep = 0; // inside pre, textarea, script or style
  const name = (p) => /^<\/?([a-z][^\s/>]*)/i.exec(p || "")?.[1];
  parts.forEach((p, i) => {
    if (p.startsWith("<!--")) return void out.push(p.includes(HOLE) ? p : "");
    const tag = name(p);
    if (tag) {
      if (/^(pre|textarea|script|style)$/i.test(tag)) keep += p[1] === "/" ? -1 : 1;
      if (p[1] === "/") return void out.push(`</${tag}>`);
      const attrs = p.slice(tag.length + 1, -1).replace(/\s*([^\s=/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?|\s+|\//g, (all, key, value) => {
        if (!key) return "";
        if (value === undefined) return " " + key;
        const text = value.replace(/^(["'])([^]*)\1$/, "$2");
        // A class list may have line breaks. Without quotes when nothing in it needs them.
        const v = key === "class" ? text.replace(/\s+/g, " ").replace(/^ | $/g, "") : text;
        return " " + key + (v === "" ? '=""' : /^[^\s"'=<>`]+$/.test(v) && !/\/$/.test(v) ? "=" + v : v.includes('"') ? `='${v}'` : `="${v}"`);
      });
      return void out.push(`<${tag}${attrs}${/\/\s*>$/.test(p) ? "/" : ""}>`);
    }
    if (keep || p === HOLE) return void out.push(p);
    p = p.replace(/[ \t\n\r\f]+/g, " ");
    if (blocks) {
      // Space next to the edge of a block is not shown.
      if (BLOCK.test(name(parts[i - 1]))) p = p.replace(/^ /, "");
      if (BLOCK.test(name(parts[i + 1]))) p = p.replace(/ $/, "");
    }
    out.push(p);
  });
  const result = out.join("").split(HOLE);
  return result.length === strings.length ? result : strings; // when unsure, leave it alone
};
export default function templates(options) {
  return { name: "jods-templates", transform(code, id) {
    if (!/\.[jt]sx?$/.test(id.split("?")[0]) || !code.includes("html`")) return;
    const edits = [];
    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(visit);
      if (node.type === "TaggedTemplateExpression" && node.tag.name === "html") {
        const q = node.quasi.quasis;
        if (q.every((x) => !x.value.raw.includes("\\"))) minify(q.map((x) => x.value.raw), options).forEach((text, i) => edits.push([q[i].start, q[i].end, text]));
      }
      for (const k in node) if (k !== "type") visit(node[k]);
    };
    visit(this.parse(code));
    for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0])) code = code.slice(0, from) + text + code.slice(to);
    return { code, map: null };
  } };
}
