// Builds one app of a prototype (or any folder with a main.*) to a dist folder, as yard.mjs does.
import { createRequire } from "node:module"; import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"), here = import.meta.dirname, main = join(here, "../../../main");
const hooked = JSON.parse(readFileSync(join(here, "../yard.json"), "utf8")).alias;
export async function buildApp(folder, dist, { jsx = "preact", jods = "hooked" } = {}) {
  const alias = Object.fromEntries(Object.entries(hooked).map(([k, v]) => [k, jods === "hooked" ? resolve(here, "..", v) : join(main, "dist", v.split("/").pop())]));
  const src = existsSync(join(folder, "src")) ? join(folder, "src") : folder;
  const entry = ["main.ts", "main.tsx", "main.js"].map((f) => join(src, f)).find(existsSync);
  rmSync(dist, { recursive: true, force: true }); mkdirSync(dist, { recursive: true });
  const nodePaths = ["/tmp/jods-bench/node_modules", join(main, "node_modules"), "/tmp/yard-prover/node_modules"];
  const own = ["react", "react-dom"].filter((n) => existsSync(join(main, "node_modules", n))).map((n) => [n, join(main, "node_modules", n)]);
  await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", target: "es2022", outfile: join(dist, "main.js"), define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], alias: { ...Object.fromEntries(own), ...alias }, nodePaths, logLevel: "silent", legalComments: "none", ...(/x$/.test(entry) ? { jsx: "automatic", jsxImportSource: jsx } : {}) });
  const html = [join(folder, "index.html"), join(folder, "../index.html")].find(existsSync);
  const css = existsSync(join(dist, "main.css")) ? '<link rel="stylesheet" href="/main.css">' : "";
  let page = html ? readFileSync(html, "utf8").replace(/<script[^>]*src=[^>]*><\/script>/, "") : `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title></head><body><div id="app"></div></body></html>`;
  writeFileSync(join(dist, "index.html"), page.replace("</head>", css + "</head>").replace("</body>", '<script type="module" src="/main.js"></script></body>'));
  return dist;
}
