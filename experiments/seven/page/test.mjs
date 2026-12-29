// node test.mjs, after make.mjs: opens the page in Chromium, plays all four things, and uses the phones by hand. PICTURES=folder for pictures
import { createRequire } from "node:module"; import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const dir = fileURLToPath(new URL("out", import.meta.url)), pictures = process.env.PICTURES, types = { html: "text/html", js: "text/javascript", webp: "image/webp" };
const http = createServer((q, r) => { try { const f = q.url === "/" ? "/index.html" : q.url; r.setHeader("content-type", types[f.split(".").pop()] || "text/plain"); r.end(readFileSync(dir + f)); } catch { r.writeHead(404).end(); } }).listen(4731);
const b = await chromium.launch(); let bad = 0;
const picture = (page, path, fullPage) => pictures && page.screenshot({ path: pictures + "/" + path, fullPage });
const is = (what, a, c) => { const x = JSON.stringify(a), y = JSON.stringify(c); if (x !== y) bad++; console.log(x === y ? "ok   " : "WRONG", what, x === y ? "" : `\n   is  ${x}\n   not ${y}`); };
for (const [name, width, height, scheme] of [["phone", 390, 720, "light"], ["pane", 740, 900, "light"], ["wide", 1280, 900, "dark"]]) {
  const page = await b.newPage({ viewport: { width, height }, colorScheme: scheme });
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/ERR_|fonts/.test(m.text())) bad++, console.log(name, m.type(), m.text().slice(0, 300)); }); page.on("pageerror", (e) => { bad++; console.log(name, "ERROR", e.stack.slice(0, 500)); });
  await page.goto("http://localhost:4731/"); await page.waitForTimeout(1200);
  const texts = () => page.evaluate(() => [...document.querySelectorAll("team-phone")].map((p) => [...p.querySelectorAll("li")].map((l) => (l.querySelector("input").checked ? "x " : "- ") + l.querySelectorAll("input")[1].value)));
  await picture(page, `p-${name}.png`);
  is(name + ": no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const [p, d] = await texts(); is(name + ": both show the board of the server", [p.length, d], [3, p]);
  if (name === "phone") {
    for (const show of ["offline", "undo", "no", "closed"]) {
      await page.click(`[data-show=${show}]`); await page.waitForTimeout(show === "no" ? 1500 : 4200); await picture(page, `s-${show}.png`);
      await page.waitForFunction((s) => !document.querySelector(`[data-show=${s}]`).disabled, show, { timeout: 40000 });
      const [x, y] = await texts(); is(show + ": both have the same", x, y); console.log("      ", JSON.stringify(x)); console.log("      ", await page.textContent("#say"));
    }
    await page.reload(); await page.waitForTimeout(1200); const [x, y] = await texts(); is("after a reload of the page all is there", [x, y].map((t) => t.length), [6, 6]);
  }
  if (name === "pane") {
    const pip = page.locator("team-phone").first(), dew = page.locator("team-phone").last();
    await pip.locator("form input").fill("Dig a hole"); await pip.locator("form button").click(); await page.waitForTimeout(900);
    is("typed on one phone, it is on the other", (await texts())[1][0], "- Dig a hole");
    await dew.locator("li").nth(1).locator("button").click(); await page.waitForTimeout(700); is("deleted there, gone here", (await texts())[0].length, 3);
    await pip.locator("nav button").nth(0).click(); await page.waitForTimeout(700); is("Undo of Pip takes only the own row", (await texts())[1].map((t) => t.slice(2)), ["Count the acorns", "Learn to swim"]);
    await dew.locator("nav button").nth(0).click(); await page.waitForTimeout(700); is("Undo of Dewey brings the deleted row back", (await texts())[0].map((t) => t.slice(2)), ["Fix the lid of the jar", "Count the acorns", "Learn to swim"]);
    await page.click("#restart"); await page.waitForTimeout(150); console.log("      ", await pip.locator("small").textContent()); await page.waitForTimeout(1600); is("after a restart of the server they are online", await pip.locator("small").textContent(), "Online");
    await page.click("#slow"); await pip.locator("li input:not([type])").first().fill("Slow"); await page.waitForTimeout(500); await picture(page, "s-slow.png"); is("slow: not there yet", (await texts())[1][0].slice(2), "Fix the lid of the jar"); await page.waitForTimeout(4200); is("slow: then it is", (await texts())[1][0].slice(2), "Slow");
    await page.click("#again"); await page.waitForTimeout(5000); is("start again", (await texts())[0].length, 3);
  }
  await picture(page, `f-${name}.png`, true); await page.close();
}
await b.close(); http.close(); console.log(bad ? bad + " WRONG" : "All right");
