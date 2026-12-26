// chrome.mjs <bundle.js> [code to run in the page]: opens a bundle in Chrome and prints errors and the page. Use with flock browser.lock
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { createServer } from "node:http";
const g = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(); const { chromium } = createRequire(import.meta.url)(createRequire(import.meta.url).resolve("playwright", { paths: [g] }));
const js = readFileSync(process.argv[2]), server = createServer((q, s) => { s.setHeader("content-type", q.url === "/main.js" ? "text/javascript" : "text/html"); s.end(q.url === "/main.js" ? js : '<!doctype html><html lang="en"><head><meta charset="UTF-8"></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>'); }).listen(0);
const b = await chromium.launch(), p = await b.newPage(); p.on("console", (m) => console.log("console:", m.text())); p.on("pageerror", (e) => console.log("error:", e.stack));
await p.goto(`http://localhost:${server.address().port}/`); await p.waitForTimeout(200);
if (process.argv[3]) console.log(await p.evaluate(process.argv[3]));
await p.waitForTimeout(100); console.log((await p.innerHTML("#app")).slice(0, 1500)); await b.close(); server.close();
