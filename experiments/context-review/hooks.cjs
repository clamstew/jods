const { chromium } = require("playwright"), esbuild = require("esbuild");
(async () => { const b = await chromium.launch();
for (const hook of ["constructor() { super(); void state.x; }", "build() { void state.x; }", "onconnect() { void state.x; }", "render() { void state.x; return html`<i></i>`; }", "ondisconnect() { void state.x; }"]) {
  const code = esbuild.buildSync({ stdin: { contents: `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
  const state = window.state = store({ x: 1, show: true }); window.n = 0;
  class Child extends JodsElement { ${hook} } Child.define("a-child");
  class Parent extends JodsElement { render() { n++; return html\`\${state.show && html\`<a-child></a-child>\`}\`; } } Parent.define("a-parent");`, resolveDir: __dirname }, bundle: true, write: false, format: "esm" }).outputFiles[0].text;
  const p = await b.newPage(); await p.setContent(`<a-parent></a-parent><script type="module">${code}</script>`); await p.waitForTimeout(30);
  if (hook.startsWith("ondis")) { await p.evaluate(() => { state.show = false; }); await p.waitForTimeout(30); }
  const before = await p.evaluate(() => n); await p.evaluate(() => { state.x = 2; }); await p.waitForTimeout(30);
  console.log((hook.split("(")[0] + "()").padEnd(16), "parent draws again:", (await p.evaluate(() => n)) - before);
} await b.close(); })();
