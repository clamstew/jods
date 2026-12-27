const { chromium } = require("playwright"), esbuild = require("esbuild");
(async () => { const b = await chromium.launch();
for (const [name, files] of [["docs page, x-tabs first", ["x-tabs", "x-tab"]], ["docs page, alphabetical (x-tab first)", ["x-tab", "x-tabs"]], ["docs page, x-tab first, and it imports x-tabs", ["x-tab-import", "x-tabs"]], ["docs page with this.closest() instead, x-tabs first", ["x-tabs", "x-tab-closest"]]]) {
  const code = esbuild.buildSync({ stdin: { contents: files.map((f) => `import "./${f}.js";`).join("\n"), resolveDir: __dirname }, bundle: true, write: false, format: "esm" }).outputFiles[0].text, log = [];
  const p = await b.newPage(); p.on("console", (m) => log.push(m.text().slice(0, 120))); p.on("pageerror", (e) => log.push(e.message));
  await p.setContent(`<x-tabs><x-tab name="a"></x-tab><x-tab name="b"></x-tab></x-tabs><script type="module">${code}</script>`); await p.waitForTimeout(60);
  const see = () => p.evaluate(() => [...document.querySelectorAll("x-tab")].map((t) => t.textContent.replace(/\s+/g, " ").trim()).join(" | "));
  const one = await see(); await p.locator("x-tab button").nth(1).click(); await p.waitForTimeout(40); console.log(name, "\n   start:", one, "\n   after a click on b:", await see(), "\n   console:", log.join("; ") || "nothing");
} await b.close(); })();
