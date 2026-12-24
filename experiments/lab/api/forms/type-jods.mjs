// Types into the four forms as a user does, with changes from outside in between. Field and state must say the same.
import { inPage, bundle } from "../run.mjs"; import { count } from "../count.mjs"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { join } from "node:path";
const { chromium } = createRequire("/tmp/jods-bench/package.json")("playwright-core"), here = new URL(".", import.meta.url).pathname;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
for (const f of ["today", "one-handler"]) {
  const c = count(readFileSync(here + f + ".js", "utf8")), p = await b.newPage(), errors = []; p.on("pageerror", (e) => errors.push(e.message)); await p.setContent("<body></body>");
  await p.addScriptTag({ type: "module", content: await bundle("jods", { stdin: { contents: `import { s } from "./${f}.js"; window.s = s;`, resolveDir: here } }) }); await p.waitForSelector("form");
  const state = () => p.evaluate(() => JSON.stringify(s)), show = (q) => p.evaluate((q) => document.querySelector(q).value, q), out = {};
  await p.focus("[name=name]"); await p.keyboard.type("Ann"); await p.keyboard.press("ArrowLeft"); await p.keyboard.type("x"); out.caret = await show("[name=name]");
  await p.focus("[name=age]"); await p.keyboard.press("Control+A"); await p.keyboard.type("1.50"); out["1.50"] = [await show("[name=age]"), JSON.parse(await state()).age]; await p.keyboard.press("Control+A"); await p.keyboard.press("Delete"); out.emptied = [await show("[name=age]"), JSON.parse(await state()).age]; await p.keyboard.type("-0.5"); out["-0.5"] = [await show("[name=age]"), JSON.parse(await state()).age];
  await p.check("[name=agree]"); await p.selectOption("select", "blue"); await p.check("[value=M]"); await p.fill("textarea", "a\nb"); out.all = await state(); out.button = await p.evaluate(() => document.querySelector("button").textContent + (document.querySelector("button").disabled ? " off" : " on"));
  await p.evaluate(() => { s.color = "red"; s.size = "S"; s.agree = false; s.note = ""; }); out.outside = await p.evaluate(() => [document.querySelector("select").value, document.querySelector(":checked[type=radio]").value, document.querySelector("[name=agree]").checked, document.querySelector("textarea").value].join());
  console.log(f.padEnd(12), "lines", c.lines, "tokens", c.tokens, "chars", c.chars, JSON.stringify(out), errors.length ? errors.slice(0, 2) : ""); await p.close();
}
await b.close();
const wrong = {};
for (const k in wrong) { const r = await inPage(await bundle("api-form", { stdin: { contents: `import { store, html, mount, ref } from "lib"; const s = store({ name: "Ann", agree: true, user: {} }); try { mount(document.body, () => html\`<input ${wrong[k]}>\`); } catch (e) { window.bad = e.message; } const i = document.querySelector("input"); if (i) { i.value = "typed"; i.dispatchEvent(new Event("input")); } window.result = Promise.resolve(window.bad || "no error, state " + JSON.stringify(s));`, resolveDir: here } })); console.log(k.padEnd(26), r.result, r.errors.slice(0, 1).join("")); }
