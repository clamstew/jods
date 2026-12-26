// How one small change grows with the table. flock <browser.lock> node tests/scale.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { readFileSync } from "node:fs";
const bench = createRequire("/tmp/jods-bench/package.json");
const { build } = bench("esbuild");
const { chromium } = bench("playwright-core");
const protos = join(import.meta.dirname, "../..");
const bundle = async (name, file) => {
  const conf = name === "backward" || name === "base-jods" ? JSON.parse(readFileSync(join(protos, name, "yard.json"), "utf8")) : {};
  const alias = Object.fromEntries(Object.entries(conf.alias ?? {}).map(([k, v]) => [k, join(protos, name, v)]));
  return (await build({ entryPoints: [join(protos, name, "apps/rows", file)], bundle: true, minify: true, format: "esm", target: "es2022", write: false, alias, nodePaths: ["/tmp/jods-bench/node_modules"], jsx: "automatic", jsxImportSource: "back", define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"] })).outputFiles[0].text;
};
const pages = { backward: await bundle("backward", "main.tsx"), jods: await bundle("base-jods", "main.js"), "lit-html": await bundle("base-lit-html", "main.js") };
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
console.log("Chrome", browser.version());
const all = {};
for (let round = 0; round < 3; round++)
  for (const [name, script] of Object.entries(pages))
    for (const count of [100, 1000, 5000, 10000]) {
      const page = await browser.newPage();
      await page.setContent("<!doctype html><body></body>");
      await page.addScriptTag({ content: script, type: "module" });
      await page.waitForFunction(() => window.app);
      const ms = await page.evaluate(async (count) => {
        const task = () => new Promise((done) => setTimeout(done));
        app.set(Array.from({ length: count }, (_, i) => ({ id: i + 1, label: "acorn " + (i + 1) })));
        await task();
        const took = [];
        for (let i = 0; i < 15; i++) {
          await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
          const from = performance.now();
          app.edit(50 + i);
          await new Promise((done) => queueMicrotask(() => queueMicrotask(() => queueMicrotask(done))));
          took.push(performance.now() - from); // only the script, without the layout
        }
        return took.sort((a, b) => a - b)[7];
      }, count);
      ((all[name] ??= {})[count] ??= []).push(ms);
      await page.close();
    }
await browser.close();
for (const [name, counts] of Object.entries(all)) console.log(name.padEnd(12), Object.entries(counts).map(([n, ms]) => `${n} rows: ${ms.sort((a, b) => a - b)[1].toFixed(2)} ms`).join("   "));
