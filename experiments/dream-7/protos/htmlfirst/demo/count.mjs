// Lines and tokens, counted like yard.mjs, for HTML and script apart, and of the head and frame of the HTML.
import { readFileSync, readdirSync } from "node:fs";
const count = (t) => { const l = t.replace(/<!--[^]*?-->/g, "").replace(/\/\*\*?[^]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").split("\n").map((x) => x.trim()).filter(Boolean); return [l.length, l.join("\n").match(/\w+|[^\w\s]/g)?.length ?? 0]; };
const root = import.meta.dirname + "/../apps/";
for (const app of ["counter", "packing", "orders", "timers"]) {
  const html = readFileSync(root + app + "/index.html", "utf8"), body = html.replace(/^[^]*<body>|<\/body>[^]*$/g, "");
  const script = readdirSync(root + app).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(root + app + "/" + f, "utf8")).join("\n");
  const [h, b, s] = [count(html), count(body), count(script)];
  console.log(app.padEnd(9), "HTML", h.join(" lines, "), "tokens, of it the head and frame", h[0] - b[0], "lines,", h[1] - b[1], "tokens | script", s.join(" lines, "), "tokens");
}
for (const d of ["native"]) for (const f of readdirSync(import.meta.dirname + "/" + d)) console.log(f.padEnd(22), count(readFileSync(import.meta.dirname + "/" + d + "/" + f, "utf8")).join(" lines, "), "tokens");
