// jods/context and ancestor() in Chrome: node new51.cjs <package dir>
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"); const root = process.argv[2];
const html = `<!doctype html><script type="importmap">{"imports":{"jods":"/dist/index.js","jods/element":"/dist/element.js","jods/html":"/dist/html.js","jods/context":"/dist/context.js"}}</script><script type=module>
import * as j from "jods"; import * as e from "jods/element"; import * as c from "jods/context"; import { html } from "jods/html"; Object.assign(window, { j, e, c, html, ok: 1 });</script>`;
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") return r.setHeader("content-type", "text/html"), r.end(html); r.setHeader("content-type", "text/javascript"); try { r.end(fs.readFileSync(path.join(root, u))); } catch { r.writeHead(404).end(); } }).listen(0, async () => {
  const b = await chromium.launch(), page = await b.newPage(); page.on("pageerror", (x) => console.log("ERROR", x.message)); await page.goto("http://localhost:" + srv.address().port); await page.waitForFunction(() => window.ok);
  const r = await page.evaluate(async () => {
    const { store } = j, { JodsElement, define, ancestor } = e, { provide, consume } = c, out = {}; let draws = 0;
    class Tabs extends JodsElement { static shadow = true; tabs = store({ open: "a", other: 0 }); onconnect() { provide(this, "tabs", this.tabs, { signal: this.signal }); } connectedCallback() { provide(this, "tabs", this.tabs); super.connectedCallback(); } render() { return html`<x-mid></x-mid>`; } }
    class Mid extends JodsElement { static shadow = true; render() { return html`<x-leaf></x-leaf>`; } }
    class Leaf extends JodsElement { connectedCallback() { this.tabs = consume(this, "tabs"); this.up = ancestor(this, Tabs); super.connectedCallback(); } render() { draws++; return html`<b>${this.tabs?.open}</b>`; } }
    define("x-leaf", Leaf); define("x-mid", Mid); define("x-tabs", Tabs); const t = document.createElement("x-tabs"); document.body.append(t); await new Promise((d) => setTimeout(d, 50));
    const leaf = (t.root || t.shadowRoot).querySelector("x-mid").root.querySelector("x-leaf"), text = () => leaf.root.textContent;
    out.shadow = !!t.shadowRoot; out.first = text(); out.ancestor = leaf.up === t; out.bySelector = ancestor(leaf, "x-tabs") === t; out.nobody = consume(leaf, "nothing", "fallback");
    t.tabs.open = "b"; await new Promise((d) => setTimeout(d, 30)); out.after = text(); const before = draws; t.tabs.other++; await new Promise((d) => setTimeout(d, 30)); out.extraDraws = draws - before; t.remove(); return out;
  }); console.log(r);
  await b.close(); srv.close();
});
