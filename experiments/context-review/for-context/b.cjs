const { run, build } = require("./run.cjs"), zlib = require("zlib"), fs = require("fs");
const J = `import { store } from "jods"; import { JodsElement, ancestor } from "jods/element"; import { html } from "jods/html"; import { provide, consume } from "jods/context";\n`;
// slot case with a change of the outer element instead of context; and all inserted by JS
const slot = (find, extra = "") => J + `
class Scope extends JodsElement { s = store({ n: 1 }); onconnect() { provide(this, "scope", this.s, { signal: this.signal }); (globalThis.SS ||= []).push(this.s); } } Scope.define("x-scope");
class Page extends JodsElement { static shadow = true; ${extra} render() { return html\`<x-scope><slot></slot></x-scope>\`; } } Page.define("x-page");
class Kid extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } } Kid.define("x-kid");
document.querySelector("#t").innerHTML = "<x-page><p><x-kid></x-kid></p></x-page><x-page><p><x-kid></x-kid></p></x-page>";`;
const sf = async () => { const g = () => [...document.querySelectorAll("x-kid")].map((k) => k.textContent).join(); const a = g(); SS[1].n = 2; await new Promise((r) => setTimeout(r, 40)); return [a, g()]; };
// two apps on one page, store per project made at run time
const apps = (find) => J + `class Pr extends JodsElement { static props = { name: "" }; s = store({ t: "" }); onconnect() { this.s.t = this.name; provide(this, "pr", this.s, { signal: this.signal }); } } Pr.define("x-project");
class Kid extends JodsElement { render() { return html\`\${${find}.t}\`; } } Kid.define("x-kid");`;
const ah = '<x-project name="one"><x-kid></x-kid></x-project><x-project name="two"><x-kid></x-kid></x-project>', af = () => [...document.querySelectorAll("x-kid")].map((k) => k.textContent).join();
// mock: the real parent is registered and does a request when it is in the page
const mock = (find) => J + `globalThis.calls = 0; class Pr extends JodsElement { s = store({ t: "real" }); onconnect() { calls++; provide(this, "pr", this.s, { signal: this.signal }); } } Pr.define("x-project");
class Kid extends JodsElement { static props = { s: null }; render() { return html\`\${${find}?.t}\`; } } Kid.define("x-kid");`;
// Lit child, answer by hand without jods/context
const L = `import { LitElement, html as lh } from "lit"; import { ContextConsumer } from "@lit/context";
class LK extends LitElement { c = new ContextConsumer(this, { context: "user", subscribe: true }); render() { return lh\`\${this.c.value ? this.c.value.name : "none"}\`; } } customElements.define("lit-kid", LK);`;
const wake = `import { onUpdate } from "jods";`;
run([
  ["slot, 2 pages by JS: consume", "<div id=t></div>", slot('consume(this, "scope")'), sf],
  ["slot, 2 pages: ancestor(Page).scope", "<div id=t></div>", slot('ancestor(this, "x-page")?.scope', 'get scope() { return this.root.querySelector("x-scope")?.s; }'), sf],
  ["2 projects: consume", ah, apps('consume(this, "pr")'), af], ["2 projects: ancestor", ah, apps("ancestor(this, Pr).s"), af], ["2 projects: closest", ah, apps('this.closest("x-project").s'), af],
  ["mock: provide on a div", "", J + mock('consume(this, "pr")').replace(J, "") + `const d = document.createElement("div"); provide(d, "pr", { t: "fake" }); d.innerHTML = "<x-kid></x-kid>"; document.body.append(d);`, () => [document.querySelector("x-kid").textContent, calls]],
  ["mock: real tag + ancestor, store replaced", "", mock('ancestor(this, "x-project")?.s') + `const d = document.createElement("x-project"); d.s = { t: "fake" }; d.innerHTML = "<x-kid></x-kid>"; document.body.append(d);`, () => [document.querySelector("x-kid").textContent, calls]],
  ["mock: prop", "", mock("this.s") + `const d = document.createElement("x-kid"); d.s = { t: "fake" }; document.body.append(d);`, () => [document.querySelector("x-kid").textContent, calls]],
  ["Lit child, listener by hand", "<div id=h><lit-kid></lit-kid></div>", `document.querySelector("#h").addEventListener("context-request", (e) => { if (e.context === "user") { e.stopImmediatePropagation(); e.callback({ name: "Ann" }); } });` + L, () => document.querySelector("lit-kid").shadowRoot.textContent.trim()],
]).then(async () => {
  const gz = (c) => zlib.gzipSync(build(c), { level: 9 }).length;
  const base = `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; globalThis.x=[store,JodsElement,html`;
  const b0 = gz(base + "]"), c = gz(`import {provide,consume} from "jods/context";` + base + ",provide,consume]"), a = gz(`import {ancestor} from "jods/element";` + base + ",ancestor]");
  console.log("gzip bytes: context +" + (c - b0), "ancestor +" + (a - b0), " only @lit/context provider+consumer", gz(`import {ContextProvider,ContextConsumer} from "@lit/context"; globalThis.x=[ContextProvider,ContextConsumer]`));
  // server: linkedom
  const { parseHTML } = await import("linkedom");
  for (const [n, f] of [["consume", 'consume(this, "pr")'], ["ancestor", 'ancestor(this, "x-project")?.s']]) {
    const w = parseHTML("<html><body></body></html>"); for (const k of ["HTMLElement", "customElements", "document", "Node", "Event", "Element"]) globalThis[k] = w[k];
    for (const shadow of ["", "static shadow = true;"]) try {
      const w = parseHTML("<html><body></body></html>"); for (const k of ["HTMLElement", "customElements", "document", "Node", "Event", "Element", "CustomEvent"]) globalThis[k] = w[k];
      new Function("return " + build(J.replace(/^/, "") + `class Pr extends JodsElement { ${shadow} s = store({ t: "ok" }); onconnect() { provide(this, "pr", this.s); } render() { return html\`<x-kid></x-kid>\`; } } Pr.define("x-project"); class Kid extends JodsElement { render() { return html\`\${String(${f}?.t)}\`; } } Kid.define("x-kid");`).replace(/^/, "(()=>{") + "})()")();
      const e = document.createElement("x-project"); document.body.append(e); await new Promise((r) => setTimeout(r, 20));
      console.log("linkedom", n, shadow || "light", "->", (e.root.querySelector("x-kid") || {}).textContent);
    } catch (e) { console.log("linkedom", n, shadow, "threw", e.message.slice(0, 100)); }
  }
});
