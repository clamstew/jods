import { build } from "esbuild"; import { chromium, sleep } from "./lib.mjs";
const b = await chromium.launch(); 
for (const [name, alias] of [["7.0", {}], ["6.2.3", { jods: "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package/dist/index.js", "jods/element": "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package/dist/element.js", "jods/html": "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package/dist/html.js" }]]) {
  const out = await build({ stdin: { contents: `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
    const s = store({ rows: [{ id: 1, t: "b" }, { id: 2, t: "a" }] });
    class XOl extends JodsElement { render() { return html\`<ol>\${s.rows.map(r => html\`<li key=\${r.id}>\${r.t}</li>\`)}</ol>\`; } } XOl.define("x-ol");
    globalThis.go = () => { const [r] = s.rows.splice(1, 1); s.rows.splice(0, 0, r); };`, resolveDir: process.cwd() }, bundle: true, format: "iife", write: false, alias });
  const p = await b.newPage(); await p.setContent("<x-ol></x-ol>"); await p.addScriptTag({ content: out.outputFiles[0].text }); await sleep(100); await p.evaluate(() => go()); await sleep(100);
  await p.screenshot({ path: `ol-${name}.png`, clip: { x: 0, y: 0, width: 200, height: 70 } });
}
await b.close();
