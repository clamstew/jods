import { createRequire } from "node:module";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild"), { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
for (const old of [0, 1, 2]) {
  const src = old === 2 ? T + "/src/html/" : old ? T + "/old623/dist/" : T + "/dist/", alias = { "jods/html": old === 2 ? src + "index.ts" : src + "html.js" };
  const r = await build({ stdin: { contents: `import { html, render } from "jods/html"; window.L = { html, render };`, resolveDir: X }, bundle: true, write: false, format: "iife", target: "es2022", alias, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"production"' } });
  const p = await b.newPage(); await p.setContent("<main></main>"); await p.addScriptTag({ content: r.outputFiles[0].text });
  console.log(["7.0", "6.2.3", "repaired"][old], await p.evaluate(() => ["<p>plain</p>", "<p>It&#39;s here</p>", "<p>a<br/>b</p>", "<details><summary>x</summary>y</details>", "<p>say &quot;hi&quot;</p>", "<p>caf\u00a0é</p>"].map((h) => { const m = document.querySelector("main"), draw = (n) => L.render(m, L.html`<i>${n}</i><article .innerHTML=${h}></article>`); draw(1); const e = m.querySelector("article").firstChild; getSelection().selectAllChildren(e); draw(2); return h + " → " + (e === m.querySelector("article").firstChild ? "same" : "MADE AGAIN, selected: " + JSON.stringify(String(getSelection()))); }).join("\n   ")));
}
await b.close();
