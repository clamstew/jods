import { chromium, fresh, server, sleep } from "./lib.mjs";
const f = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x3/off.jsonl"; fresh(f); const s = await server(4870, f);
const b = await chromium.launch(), c = await b.newContext(), p = await c.newPage(); await p.goto("http://localhost:4870/"); await sleep(500);
await p.fill(".add-board input", "B"); await p.press(".add-board input", "Enter"); await sleep(300);
await c.setOffline(true); const t = Date.now(); await p.fill(".board-name", "typed offline");
let last; while (Date.now() - t < 60000) { const o = await p.locator(".online").textContent(); if (o !== last) console.log(((Date.now() - t) / 1000).toFixed(1), "s:", (last = o)); if (o.startsWith("Offline")) break; await sleep(200); }
await b.close(); s.kill(); process.exit();
