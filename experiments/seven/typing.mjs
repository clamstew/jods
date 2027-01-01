// A person types numbers into fields, key by key, in Chrome. Once into a field that shows 0, once over a 5 that is selected: node typing2.mjs <dist> …
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
const KINDS = { a: "type=number, valueAsNumber", d: "type=number, +value", c: "a text field, +value" }, NUMBERS = ["-0.5", "1.05", "-5", "1e3", "0.001", "100", "-12.50", ".5", "10.00"];
for (const D of process.argv.slice(2)) {
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") return r.setHeader("content-type", "text/html"), r.end("<body></body>"); try { const t = fs.readFileSync(path.join(D, u)); r.setHeader("content-type", "text/javascript"); r.end(t); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("error", e.message)); await p.goto("http://localhost:" + srv.address().port + "/");
  await p.evaluate(async () => { const { store } = await import("/index.js"), { JodsElement } = await import("/element.js"), { html } = await import("/html.js"); const s = (window.s = store({ a: 1, c: 1, d: 1, x: 0 }));
    (class extends JodsElement { render() { return html`${s.x}<input id=a type=number step=any .value=${s.a} @input=${(e) => (s.a = e.target.valueAsNumber)}><input id=d type=number step=any .value=${s.d} @input=${(e) => (s.d = +e.target.value)}><input id=c inputmode=decimal .value=${s.c} @input=${(e) => (s.c = +e.target.value)}>`; } }).define("my-form"); document.body.append(document.createElement("my-form")); await new Promise((r) => setTimeout(r, 20)); });
  const out = []; for (const id in KINDS) for (const from of [0, 5]) for (const other of [0, 1]) {
    const wrong = []; for (const text of NUMBERS) {
      await p.evaluate(([id, from]) => { document.activeElement?.blur(); s[id] = 77; return new Promise((r) => setTimeout(() => ((s[id] = from), setTimeout(r, 4)), 4)); }, [id, from]);
      await p.evaluate((id) => { const el = document.querySelector("#" + id); el.focus(); el.select(); }, id);
      for (const c of text) { await p.keyboard.type(c); await p.evaluate((other) => (other && s.x++, new Promise((r) => setTimeout(r, 1))), other); }
      const is = await p.evaluate((id) => [document.querySelector("#" + id).value, s[id]], id); if (!(is[1] === +text && +is[0] === +text)) wrong.push(text + " → " + is.join("/"));
    }
    out.push(`  ${KINDS[id].padEnd(28)} over ${from}${other ? ", something else draws" : "                       "}  ${9 - wrong.length} of 9  ${wrong.slice(0, 4).join("  ")}`);
  }
  // Escape puts back a 0 while somebody is in the field
  const esc = await p.evaluate(async () => { const el = document.querySelector("#a"), w = () => new Promise((r) => setTimeout(r, 4)); el.blur(); s.a = 7; await w(); el.focus(); el.select(); return 1; }); await p.keyboard.type("-"); await p.evaluate(() => new Promise((r) => setTimeout(r, 4))); const two = await p.evaluate(async () => { s.a = 0; await new Promise((r) => setTimeout(r, 4)); return [document.querySelector("#a").value, document.querySelector("#a").validity.badInput]; });
  console.log(D); console.log(out.join("\n")); console.log("  a '-' stands there, and the code writes 0:", two[0] === "0" ? "shows 0" : "the '-' stays"); srv.close(); await p.close();
}
await b.close();
