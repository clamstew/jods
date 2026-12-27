const { chromium } = require("playwright"), esbuild = require("esbuild");
const code = esbuild.buildSync({ stdin: { contents: `
import { LitElement, html as lh } from "lit"; import { ContextProvider, ContextConsumer, createContext } from "@lit/context";
import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; import { provide, consume } from "jods/context";
const KEY = createContext("theme");
// 1. jods provides, Lit asks
window.jodsTheme = store({ color: "red" });
class JP extends JodsElement { onconnect() { provide(this, KEY, jodsTheme, { signal: this.signal }); } } JP.define("j-provider");
class LP extends LitElement { p = new ContextProvider(this, { context: KEY, initialValue: { color: "red" } }); createRenderRoot() { return this; } } customElements.define("l-provider", LP);
class LC extends LitElement { c = new ContextConsumer(this, { context: KEY, subscribe: true }); render() { return lh\`\${this.c.value?.color}\`; } } customElements.define("l-consumer", LC);
// 2. Lit provides, jods asks

class JC extends JodsElement { static shadow = true; render() { return html\`\${consume(this, KEY)?.color}\`; } } JC.define("j-consumer");
// 3. Lit's own pair, for comparison
`, resolveDir: __dirname }, bundle: true, write: false, format: "esm" }).outputFiles[0].text;
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.setContent(`<j-provider><l-consumer id="a"></l-consumer></j-provider><l-provider id="lp"><j-consumer id="b"></j-consumer><l-consumer id="c"></l-consumer></l-provider><script type="module">${code}</script>`); await p.waitForTimeout(80);
const see = () => p.evaluate(() => ["a", "b", "c"].map((i) => document.getElementById(i).shadowRoot.textContent.trim()).join(" | "));
console.log("jods->Lit | Lit->jods | Lit->Lit"); console.log("start:        ", await see());
await p.evaluate(() => { jodsTheme.color = "blue"; document.getElementById("lp").p.setValue({ color: "blue" }); }); await p.waitForTimeout(80); console.log("after a change:", await see()); await b.close(); })();
