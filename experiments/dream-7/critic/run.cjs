// node run.cjs [names...]   runs each small program in p/ with the prototype and with jods, in Chromium, side by side
// A program is a page. A block /*play ... */ at its end is Playwright code with { page, ctx, url, sleep, text }.
const { chromium } = require("playwright"), { buildSync } = require("/tmp/jods-bench/node_modules/esbuild"), fs = require("fs"), path = require("path"), http = require("http");
const D = path.resolve(__dirname, ".."), C = __dirname;
const LIBS = (process.env.LIBS || "objects,base-jods").split(",");
const aliasOf = (lib) => { const at = /^full/.test(lib) ? C + "/full" : path.join(D, "protos", lib), conf = JSON.parse(fs.readFileSync(at + "/yard.json")), a = {}; for (const [k, v] of Object.entries(conf.alias)) a[k] = path.resolve(at, v); return a; };
const args = process.argv.slice(2), names = fs.readdirSync(C + "/p").filter((f) => /\.js$/.test(f) && (!args.length || args.some((a) => f.startsWith(a)))).sort();
const results = fs.existsSync(C + "/results.json") ? JSON.parse(fs.readFileSync(C + "/results.json")) : {};
const limit = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what)), ms))]);
(async () => {
  for (const name of names) {
    const src = fs.readFileSync(`${C}/p/${name}`, "utf8"), play = src.match(/\/\*play([^]*?)\*\//)?.[1];
    for (const lib of LIBS) {
      const out = []; let js = "";
      try {
        const alias = aliasOf(lib); if (lib !== "base-jods") alias["jods/h"] ??= D + "/main/dist/h.js";
        js = buildSync({ entryPoints: [`${C}/p/${name}`], bundle: true, format: "esm", write: false, alias, define: { "process.env.NODE_ENV": '"production"', ...(/^full/.test(lib) && Object.fromEntries("COMPUTED,SUBSCRIBE,JSON,FAST,SMALL,STEPS,TRAVEL,DIFF,PERSIST,SAFE,BUILD,HYDRATE".split(",").map((n) => [`__${n}__`, "true"]).concat([["__KEYS__", String(lib === "full-keys")]]))) }, logLevel: "silent" }).outputFiles[0].text;
      } catch (e) { out.push("BUILD " + e.errors.map((x) => x.text).join("; ").slice(0, 200)); }
      if (js) {
        const s = http.createServer((q, r) => q.url.startsWith("/main.js") ? r.setHeader("content-type", "text/javascript").end(js) : r.setHeader("content-type", "text/html").end('<!doctype html><body><div id="app"></div><script type="module" src="/main.js"></script>')).listen(0);
        const url = "http://localhost:" + s.address().port + "/";
        const b = await chromium.launch(/bfcache/.test(name) ? { ignoreDefaultArgs: ["--disable-back-forward-cache"] } : {}); const ctx = await b.newContext(); ctx.setDefaultTimeout(4000);
        const last = []; const note = (t) => { if (last.at(-1) === t) return; last.push(t); if (out.length < 40) out.push(t); };
        ctx.on("page", (p) => { p.on("pageerror", (e) => note("ERROR " + (e.message || e).slice(0, 160))); p.on("console", (m) => note((m.type() === "error" ? "CONSOLE.ERROR " : "") + m.text().slice(0, 300))); });
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        try {
          await limit((async () => {
            const page = await ctx.newPage(); await page.goto(url); await sleep(150);
            const text = (p = page) => p.evaluate(() => document.querySelector("#app").innerText.replace(/\s+/g, " ").trim());
            if (play) { const r = await new (Object.getPrototypeOf(async () => {}).constructor)("page", "ctx", "url", "sleep", "text", "say", play)(page, ctx, url, sleep, text, (...x) => out.push("play: " + x.map((y) => typeof y === "string" ? y : JSON.stringify(y)).join(" "))); if (r !== undefined) out.push("play: " + JSON.stringify(r)); }
            else out.push("page: " + JSON.stringify(await text()));
          })(), (/(rate|typing)/.test(name) ? 45000 : 12000), "FROZEN: no answer");
        } catch (e) { out.push(/FROZEN|Timeout|closed/.test(e.message) ? "FROZEN? " + e.message.split("\n")[0].slice(0, 120) : "PLAY FAILED " + e.message.slice(0, 200)); }
        await limit(b.close(), 3000, "x").catch(() => b.process?.()?.kill("SIGKILL")); s.close(); s.closeAllConnections?.();
      }
      (results[name] ||= {})[lib] = out;
      console.log(`${name}  ${lib === "base-jods" ? "jods 5" : lib}\n   ${out.join("\n   ")}`);
    }
  }
  fs.writeFileSync(C + "/results.json", JSON.stringify(results, null, 1)); process.exit(0);
})();
