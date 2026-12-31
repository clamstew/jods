// A browser with jods 7 or 6.2.3. const b = await open("7"); await b.run(async (j) => {...}, arg); b.close()
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const pw = createRequire("/")("playwright");
export const dirs = { "7": "/tmp/claude-0/s/136392346579/scratchpad/seven/r4", "6": "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package" };
const type = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".map": "application/json" };
const page = (v, dev, body, hyd) => `<!doctype html><html><head><meta charset="utf-8"><title>t</title><script type="importmap">${JSON.stringify({
  imports: Object.fromEntries([["jods", dev ? "index.dev" : "index"], ["jods/element", dev ? "element.dev" : "element"], ["jods/html", "html"], ["jods/html/hydrate", "html-hydrate"], ["jods/h", "h"], ["jods/list", "list"], ["jods/history", "history"], ["jods/web", dev ? "web.dev" : "web"], ["jods/batch", "batch"]].map(([a, f]) => [a, `/${v}/dist/${f}.js`])),
})}</script></head><body>${body}</body></html>`;
let server;
export const bodies = new Map();
export async function open(v = "7", { dev = false, browser = process.env.BROWSER || "chromium", body = "", args = [], channel } = {}) {
  if (!server) {
    server = http.createServer((q, r) => {
      const u = new URL(q.url, "http://x");
      const m = u.pathname.match(/^\/(6|7)\/(dist\/.*)$/);
      if (m) {
        const f = path.join(dirs[m[1]], m[2]);
        if (!fs.existsSync(f)) return r.writeHead(404).end();
        r.writeHead(200, { "content-type": type[path.extname(f)] || "text/plain" });
        return fs.createReadStream(f).pipe(r);
      }
      const w = u.pathname.match(/^\/w4\/([\w-]+\.m?js)$/);
      if (w) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(new URL("./" + w[1], import.meta.url))); }
      const p = u.pathname.match(/^\/p\/(\d+)$/);
      if (p && bodies.has(+p[1])) { r.writeHead(200, { "content-type": "text/html" }); return r.end(bodies.get(+p[1])); }
      r.writeHead(404).end();
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    server.unref();
  }
  const id = bodies.size + 1;
  bodies.set(id, page(v, dev, body));
  const at = "/tmp/claude-0/s/136392346579/scratchpad/seven/browsers/", env = { ...process.env, HOME: new URL("./home", import.meta.url).pathname };
  const b = await pw[browser].launch({ args, ...(channel ? { channel } : {}), ...(browser === "firefox" ? { channel: "moz-firefox", executablePath: at + "ff/bin/FirefoxApp/firefox", env } : browser === "webkit" ? { executablePath: at + "ms/ms-playwright/webkit-2359/pw_run.sh", env } : {}) });
  const p = await b.newPage();
  const log = [];
  p.on("console", (m) => log.push(`${m.type()}: ${m.text()}`));
  p.on("pageerror", (e) => log.push(`pageerror: ${e.message}`));
  await p.goto(`http://127.0.0.1:${server.address().port}/p/${id}`);
  const load = async () => {
    const names = ["jods", "jods/element", "jods/html", "jods/h", "jods/list", "jods/history"];
    const all = await Promise.all(names.map((n) => import(n)));
    const j = Object.assign({}, ...all);
    j.hydrate = await import("jods/html/hydrate");
    j.tick = () => new Promise((r) => setTimeout(r, 5));
    j.flush ||= () => {};
    window.j = j;
  };
  await p.evaluate(load);
  return { b, p, log, v, run: (fn, arg) => p.evaluate(`(async () => (${fn.toString()})(window.j, ${JSON.stringify(arg) ?? "undefined"}))()`), close: async () => { await b.close(); } };
}
/** Runs the same function in 7 and in 6.2.3 and prints both. */
export async function both(name, fn, opts = {}) {
  for (const v of opts.only || ["7", "6"]) {
    const b = await open(v, opts);
    let out;
    try { out = await b.run(fn, opts.arg); } catch (e) { out = "THROWN " + e.message.split("\n").slice(0, 3).join(" | "); }
    console.log(`${name} [${v}]`, JSON.stringify(out), b.log.length ? "\n    log: " + b.log.slice(0, 6).join("\n    log: ") : "");
    await b.close();
  }
}
export const end = () => server?.close();
