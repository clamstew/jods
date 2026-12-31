// How often does a frame load, and does a video go on, when something else on the page changes? node frame.mjs
import { createRequire } from "node:module"; import { createServer } from "node:http";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild"), { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
for (const [name, file] of [["7.0", T + "/dist/html.js"], ["6.2.3", T + "/old623/dist/html.js"], ["repaired", T + "/src/html/index.ts"]]) {
  const r = await build({ stdin: { contents: `import { html, render } from "jods/html"; window.L = { html, render };`, resolveDir: X }, bundle: true, write: false, format: "iife", target: "es2022", alias: { "jods/html": file }, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"production"' } });
  let loads = 0; const s = createServer((q, res) => { if (q.url === "/frame") loads++; res.writeHead(200, { "content-type": "text/html" }).end(q.url === "/frame" ? "<input>" : "<main></main>"); }).listen(0);
  const p = await b.newPage(); await p.goto(`http://localhost:${s.address().port}/`); await p.addScriptTag({ content: r.outputFiles[0].text });
  await p.evaluate(async () => { for (let n = 0; n < 5; n++) { L.render(document.querySelector("main"), L.html`<i>${n}</i><iframe .src=${"/frame"}></iframe>`); await new Promise((r) => setTimeout(r, 100)); } });
  console.log(name, "5 renders, the frame loaded", loads, "times"); await p.close(); s.close(); s.closeAllConnections();
}
await b.close();
