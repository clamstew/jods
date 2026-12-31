// A small static server for the pages of these scripts: / is the page given, /dist is the library of this copy, /old is 6.2.3
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const root = "/tmp/claude-0/s/136392346579/scratchpad/seven/";
export const serve = (pages) => new Promise((ok) => {
  const s = createServer((q, a) => {
    const url = new URL(q.url, "http://x"), page = pages[url.pathname];
    if (page) return a.writeHead(200, { "content-type": "text/html", "cache-control": pages.cache || "no-cache" }), a.end(typeof page === "function" ? page(url) : page);
    try { const t = readFileSync(url.pathname.startsWith("/old/") ? root + "n623/package/dist/" + url.pathname.slice(5) : root + "r3/dist/" + url.pathname.replace("/dist/", "")); a.writeHead(200, { "content-type": "text/javascript", "access-control-allow-origin": "*" }); a.end(t); } catch { a.writeHead(404); a.end(); }
  }).listen(0, () => ok({ port: s.address().port, close: () => s.close(), url: `http://localhost:${s.address().port}` }));
});
export const map = `<script type="importmap">{"imports":{"jods":"/dist/index.js","jods/element":"/dist/element.js","jods/html":"/dist/html.js","jods/history":"/dist/history.js","jods/persist":"/dist/persist.js","jods/live":"/dist/live.js"}}</script>`;
export const oldMap = `<script type="importmap">{"imports":{"jods":"/old/index.js","jods/element":"/old/element.js","jods/html":"/old/html.js","jods/history":"/old/history.js","jods/persist":"/old/persist-local.js"}}</script>`;
