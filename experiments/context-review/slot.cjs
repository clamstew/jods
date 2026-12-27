const { chromium } = require("playwright"), esbuild = require("esbuild"), zlib = require("zlib"), fs = require("fs");
const code = esbuild.buildSync({ stdin: { contents: `import { store } from "jods"; import { JodsElement, ancestor } from "jods/element"; import { html } from "jods/html"; import { provide, consume } from "jods/context";
const flat = (el, match) => { for (let n = el; (n = n.assignedSlot || n.parentNode || n.host); ) if (match.call ? n instanceof match : n.matches?.(match)) return n; return null; };
class Scope extends JodsElement { s = store({ v: "scope" }); onconnect() { provide(this, "k", this.s, { signal: this.signal }); } } Scope.define("x-scope");
class Page extends JodsElement { static shadow = true; render() { return html\`<x-scope><slot></slot></x-scope>\`; } } Page.define("x-page");
class Kid extends JodsElement { static shadow = true; render() { return html\`\`; } } Kid.define("x-kid");
window.go = () => { const k = document.querySelector("x-kid"); return { consume: consume(k, "k")?.v, ancestor: ancestor(k, Scope)?.s.v, closest: k.closest("x-scope")?.s.v, ancestorWithSlot: flat(k, Scope)?.s.v, hostStillFound: flat(k, "x-page")?.localName }; };
class Tree extends HTMLElement { connectedCallback() { provide(this, "d", (consume(this, "d") ?? -1) + 1); this.first = consume(this, "d"); } } customElements.define("x-tree", Tree);
class Tree2 extends HTMLElement { connectedCallback() { provide(this, "d2", "mine"); this.first = consume(this, "d2"); } } customElements.define("x-tree2", Tree2);`, resolveDir: __dirname }, bundle: true, write: false, format: "esm" }).outputFiles[0].text;
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.setContent(`<x-page><x-kid></x-kid></x-page><x-tree2 id="o"><x-tree2 id="i"></x-tree2></x-tree2><script type="module">${code}</script>`); await p.waitForTimeout(50);
console.log(await p.evaluate(() => go())); console.log("asks after providing itself, gets:", await p.evaluate(() => document.getElementById("i").first)); await b.close(); })();
const el = fs.readFileSync("node_modules/jods/dist/element.js", "utf8"); console.log("ancestor in the build:", el.match(/for\s*\(let \w+\s*=\s*\w+;\s*\w+\s*=\s*\w+\.parentNode\s*\|\|\s*\w+\.host;?\s*\)/)?.[0]);
const m = el.match(/(\w+)=(\w+)\.parentNode\|\|\2\.host/); if (m) { const n = el.replace(m[0], `${m[1]}=${m[2]}.assignedSlot||${m[2]}.parentNode||${m[2]}.host`); console.log("jods/element gzip:", zlib.gzipSync(el, { level: 9 }).length, "->", zlib.gzipSync(n, { level: 9 }).length); }
