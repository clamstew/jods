// Three pages of one app: all files at the start, or each when its tag shows up. node build.mjs [dist of jods]
import { createRequire } from "node:module"; import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs"; import path from "node:path"; import { gzipSync } from "node:zlib";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"), here = import.meta.dirname, out = path.join(here, "out"), src = path.join(here, "src"), dist = path.resolve(process.argv[2]);
rmSync(out, { recursive: true, force: true }); rmSync(src, { recursive: true, force: true }); mkdirSync(src, { recursive: true });
for (const a of ["packing", "orders", "timers"]) { cpSync(path.join(here, "../seven-final/apps", a), path.join(src, a), { recursive: true }); const f = path.join(src, a, "main.ts"), t = readFileSync(f, "utf8"); writeFileSync(f, t.replace(/\ndocument\.querySelector\("#app"\)![^]*$/, "\n")); }
writeFileSync(path.join(src, "orders/main.ts"), readFileSync(path.join(src, "orders/main.ts"), "utf8") + `\nclass OrderPage extends JodsElement { render() { return html\`<h1>Tea shop</h1><product-search></product-search><order-form></order-form>\`; } }\nOrderPage.define("order-page");\n`);
const shell = `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
const nav = store({ page: "packing" });
class MyApp extends JodsElement { render() { return html\`<nav>\${["packing", "orders", "timers"].map((p) => html\`<button @click=\${() => (nav.page = p)}>\${p}</button>\`)}</nav>
  \${nav.page === "packing" ? html\`<packing-list></packing-list>\` : nav.page === "orders" ? html\`<order-page></order-page>\` : html\`<kitchen-timers></kitchen-timers>\`}\`; } }
MyApp.define("my-app");\n`;
writeFileSync(path.join(src, "eager.ts"), `import "./packing/main"; import "./orders/main"; import "./timers/main";\n` + shell);
writeFileSync(path.join(src, "lazy.ts"), `import { lazy } from "../lazy.js";\n` + shell + `lazy({ "packing-list": () => import("./packing/main"), "order-page": () => import("./orders/main"), "kitchen-timers": () => import("./timers/main") });\n`);
writeFileSync(path.join(src, "shell.ts"), shell);
const alias = Object.fromEntries(["", "/element", "/html", "/persist/local", "/history", "/batch"].map((k) => ["jods" + k, path.join(dist, (k ? k.slice(1).replaceAll("/", "-") : "index") + ".js")])), gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
for (const kind of ["eager", "lazy", "shell"]) {
  const r = await build({ entryPoints: [path.join(src, kind + ".ts")], outdir: path.join(out, kind), bundle: true, splitting: true, minify: true, format: "esm", target: "es2022", alias, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], metafile: true, chunkNames: "[name]-[hash]" });
  const files = r.metafile.outputs, all = Object.keys(files), entry = all.find((f) => files[f].entryPoint?.endsWith(kind + ".ts")), need = (f, seen = new Set()) => { if (seen.has(f)) return seen; seen.add(f); for (const i of files[f].imports) if (i.kind === "import-statement") need(i.path, seen); return seen; }, sum = (set) => [...set].reduce((n, f) => n + gz(f), 0), start = need(entry);
  const pages = Object.fromEntries(all.filter((f) => files[f].entryPoint?.endsWith("/main.ts")).map((f) => [files[f].entryPoint.split("/").at(-2), sum([...need(f)].filter((x) => !start.has(x)))]));
  console.log(kind.padEnd(6), "at the start:", sum(start), "B in", start.size, "files", kind === "lazy" ? "| then per page: " + JSON.stringify(pages) : "");
  writeFileSync(path.join(out, kind, "index.html"), `<!doctype html><title>x</title><my-app></my-app><script type="module" src="./${path.basename(entry)}"></script>`);
}
const own = await build({ entryPoints: [path.join(here, "lazy.js")], bundle: true, minify: true, format: "esm", target: "es2022", write: false }); console.log("lazy() alone:", gzipSync(own.outputFiles[0].contents, { level: 9 }).length, "B");
