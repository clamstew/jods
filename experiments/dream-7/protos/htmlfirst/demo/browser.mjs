// Bundles one entry with the library and opens it in Chromium: await open("demo/takeover", { delay, csp, dev })
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs"; import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
export const { chromium } = createRequire(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim() + "/")("playwright");
const alias = Object.fromEntries(Object.entries(JSON.parse(readFileSync(root + "/yard.json")).alias).map(([k, v]) => [k, resolve(root, v)]));
export const bundle = async (entry, dev = false, more = {}) => (await build({ entryPoints: [entry], bundle: true, minify: !dev, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": dev ? '"development"' : '"production"' }, alias, nodePaths: ["/tmp/jods-bench/node_modules"], ...more })).outputFiles[0].text;
export async function open(folder, { delay = 0, csp, dev = false, html, browser, init } = {}) {
  const dir = resolve(root, folder), entry = ["main.ts", "main.js"].map((f) => dir + "/" + f).find(existsSync), js = await bundle(entry, dev);
  const page = html ?? readFileSync(dir + "/index.html", "utf8");
  const server = createServer((q, s) => { const head = csp ? { "content-security-policy": csp } : {};
    if (q.url === "/main.js") setTimeout(() => (s.writeHead(200, { "content-type": "text/javascript", ...head }), s.end(js)), delay);
    else s.writeHead(q.url === "/" ? 200 : 404, { "content-type": "text/html", ...head }), q.url === "/" ? s.end(page) : q.url !== "/main.js" && s.end(); }).listen(0);
  await new Promise((d) => server.once("listening", d));
  const own = browser ?? (await chromium.launch()); const tab = await own.newPage(); const log = [];
  tab.on("console", (m) => log.push(m.type() + ": " + m.text())); tab.on("pageerror", (e) => log.push("uncaught: " + e.message));
  if (init) await tab.addInitScript(init);
  await tab.goto(`http://localhost:${server.address().port}/`, { waitUntil: delay ? "commit" : "load" });
  return { page: tab, log, js, close: async () => { server.close(); server.closeAllConnections(); browser ? await tab.close() : await own.close(); } };
}
