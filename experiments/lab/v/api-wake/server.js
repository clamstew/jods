// Runs anywhere, without a DOM: html`...` to a string. A list hole becomes <!--[-->...<!--]-->, a text in it ends with <!--,-->.
const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), empty = (v) => v == null || v === false;
export const toString = (item) => {
  if (Array.isArray(item)) return item.map(toString).join("");
  if (empty(item) || item === true) return "";
  if (!item.strings) return esc(item) + "<!--,-->";
  let out = item.strings[0];
  item.values.forEach((value, i) => {
    const next = item.strings[i + 1], bare = /\s([@?.]?)([^\s"'=<>]+)=(["']?)$/.exec(out); // name= right before the value
    if (!/<[^>]*$/.test(out)) out += "<!--[-->" + toString(value) + "<!--]-->";
    else if (!bare || (!bare[1] && bare[3] && next[0] !== bare[3])) out += empty(value) ? "" : esc(value); // a part of class="a ${b}"
    else {
      const [all, kind, name, quote] = bare; out = out.slice(0, -all.length);
      const attr = kind === "." ? { value: "value", checked: "checked" }[name] : name;
      const on = kind === "?" || name === "checked" ? !!value : !empty(value);
      if (kind !== "@" && name !== "key" && attr && on) out += ` ${attr}="${value === true || kind === "?" || name === "checked" ? "" : esc(value)}"`;
      if (quote) { out += "\u0000"; }
    }
    out = out.endsWith("\u0000") ? out.slice(0, -1) + next.slice(1) : out + next;
  });
  return out;
};
