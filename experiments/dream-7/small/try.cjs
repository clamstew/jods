// try.cjs <proto> <app>: builds one app, opens it and prints errors and the page
const { chromium } = require("playwright"), { buildSync } = require("/tmp/jods-bench/node_modules/esbuild"), fs = require("fs"), path = require("path"), http = require("http");
const D = "/tmp/claude-0/s/136392346579/scratchpad/dream"; const [proto, app] = process.argv.slice(2), P = path.join(D, "protos", proto), conf = JSON.parse(fs.readFileSync(P + "/yard.json"));
const js = buildSync({ entryPoints: [P + "/apps/" + app + "/main.ts"], bundle: true, format: "esm", write: false, alias: Object.fromEntries(Object.entries(conf.alias).map(([k, v]) => [k, path.resolve(P, v)])), logLevel: "error" }).outputFiles[0].text;
(async () => { const s = http.createServer((q, r) => q.url === "/main.js" ? r.setHeader("content-type", "text/javascript").end(js) : r.setHeader("content-type", "text/html").end('<!doctype html><div id="app"></div><script type="module" src="/main.js"></script>')).listen(0); 
const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", e.stack.slice(0, 500))); p.on("console", (m) => console.log("LOG", m.text().slice(0, 300)));
p.setDefaultTimeout(3000); await p.goto("http://localhost:" + s.address().port); await p.waitForTimeout(200); console.log((await p.innerHTML("#app")).slice(0, 700));
if (process.argv[4]) { try { console.log(await eval("(async()=>{" + process.argv[4] + "})()")); } catch (e) { console.log("FAIL", e.message.slice(0, 300)); } console.log((await p.innerHTML("#app")).slice(0, 1200)); }
await b.close(); s.close(); })();
