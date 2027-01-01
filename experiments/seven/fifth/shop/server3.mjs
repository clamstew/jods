import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";
import { seed } from "./app/seed.js";
const here = path.dirname(new URL(import.meta.url).pathname);
const dist = process.env.DIST || path.join(here, "../u1/dist");
const dev = process.env.DEV === "1";
export async function start(port, { file } = {}) {
  const { store } = await import(pathToFileURL(path.join(dist, "index.js")));
  const { persist, serve } = await import(pathToFileURL(path.join(dist, "live-server.js")));
  let shop, stop; const boot = () => { stop?.(); shop = store(seed()); stop = file ? persist(shop, file) : null; }; boot();
  const ents = { jods: "index", "jods/element": "element", "jods/html": "html", "jods/history": "history", "jods/persist": "persist", "jods/live": "live", "jods/i18n": "i18n", "jods/h": "h", "jods/list": "list" };
  const imports = JSON.stringify(Object.fromEntries(Object.entries(ents).map(([k, v]) => [k, `/dist/${dev && fs.existsSync(`${dist}/${v}.dev.js`) ? v + ".dev" : v}.js`])));
  const server = http.createServer((q, r) => {
    const p = q.url.split("?")[0];
    try {
      if (p === "/") { r.setHeader("content-type", "text/html"); return r.end(fs.readFileSync(path.join(here, "app/index.html"), "utf8").replace("{IMPORTS}", imports)); }
      const f = p.startsWith("/dist/") ? path.join(dist, p.slice(6)) : path.join(here, p);
      const body = fs.readFileSync(f); r.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "text/plain"); r.end(body);
    } catch { r.statusCode = 404; r.end("no"); }
  });
  const sockets = new Set();
  const wss = new WebSocketServer({ server, path: "/live" });
  const cut = new Set(), who = new Map();
  wss.on("connection", (s, q) => { const name = /tab=(\w+)/.exec(q.headers.cookie ?? "")?.[1]; if (cut.has(name)) return s.terminate(); who.set(s, name); sockets.add(s); s.on("close", () => sockets.delete(s)); serve(shop, s); });
  await new Promise(ok => server.listen(port, ok));
  return { get shop() { return shop; }, sockets, restart() { for (const s of sockets) s.terminate(); boot(); }, cut(name) { cut.add(name); for (const [s, n] of who) if (n === name) s.terminate(); }, heal(name) { cut.delete(name); }, close: () => { for (const s of sockets) s.terminate(); wss.close(); server.closeAllConnections(); server.close(); } };
}
if (process.argv[1] === new URL(import.meta.url).pathname) { await start(+process.argv[2] || 8101); console.log("up"); }
