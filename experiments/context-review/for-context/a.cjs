const J = `import { store } from "jods"; import { JodsElement, ancestor } from "jods/element"; import { html } from "jods/html"; import { provide, consume } from "jods/context";\n`;
const wait = `const w=()=>new Promise(r=>setTimeout(r,40));`;
// 1. Provider inside a shadow root, around a <slot>. Child is slotted.
const slot = (mode, find) => J + `
class Scope extends JodsElement { s = store({ n: 1 }); onconnect() { provide(this, "scope", this.s, { signal: this.signal }); globalThis.S = this.s; } }
Scope.define("x-scope");
class Page extends JodsElement { static shadow = ${mode}; render() { return html\`<x-scope><slot></slot></x-scope>\`; } }
Page.define("x-page");
const up = (el, m) => { for (let n = el; (n = n.assignedSlot || n.parentNode || n.host); ) if (n instanceof m) return n; };
class Kid extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } }
Kid.define("x-kid");`;
const slotFn = async () => { const w = () => new Promise((r) => setTimeout(r, 40)), k = document.querySelector("x-kid"), a = k.textContent; S.n = 2; await w(); return [a, k.textContent]; };
const slotCases = [];
for (const [m, mode] of [["open", "true"], ["closed", '{ mode: "closed" }']])
  for (const [n, f] of [["consume", 'consume(this, "scope")'], ["ancestor", "ancestor(this, Scope)?.s"], ["closest", 'this.closest("x-scope")?.s'], ["own walk with assignedSlot", "up(this, Scope)?.s"]])
    slotCases.push([`1 slot, ${m}: ${n}`, "<x-page><x-kid></x-kid></x-page>", slot(mode, f), slotFn]);
// 2. Lit
const L = `import { LitElement, html as lh } from "lit"; import { ContextProvider, ContextConsumer, createContext } from "@lit/context";\n`;
const litKid = `class LK extends LitElement { c = new ContextConsumer(this, { context: "user", subscribe: true }); render() { return lh\`\${this.c.value ? this.c.value.name : "none"}\`; } } customElements.define("lit-kid", LK);`;
const jodsKid = `class JK extends JodsElement { render() { const u = consume(this, "user"); return html\`\${u ? u.name : "none"}\`; } } JK.define("jods-kid");`;
const lit = [
  ["2 jods provides, Lit reads; then store write", "<j-app><lit-kid></lit-kid></j-app>", J + L + `class A extends JodsElement { u = store({ name: "Ann" }); onconnect() { provide(this, "user", this.u); } } A.define("j-app");` + litKid,
    async () => { const w = () => new Promise((r) => setTimeout(r, 40)), k = document.querySelector("lit-kid"), a = k.shadowRoot.textContent.trim(); document.querySelector("j-app").u.name = "Bob"; await w(); return [a, k.shadowRoot.textContent.trim()]; }],
  ["2 Lit provides plain, jods reads; then setValue", "<l-app><jods-kid></jods-kid></l-app>", J + L + `class A extends LitElement { p = new ContextProvider(this, { context: "user", initialValue: { name: "Ann" } }); render() { return lh\`<slot></slot>\`; } } customElements.define("l-app", A);` + jodsKid,
    async () => { const w = () => new Promise((r) => setTimeout(r, 40)), k = document.querySelector("jods-kid"), a = k.textContent; document.querySelector("l-app").p.setValue({ name: "Bob" }); await w(); return [a, k.textContent]; }],
  ["2 Lit provides a jods store, jods reads; write", "<l-app><jods-kid></jods-kid></l-app>", J + L + `const u = store({ name: "Ann" }); globalThis.U = u; class A extends LitElement { p = new ContextProvider(this, { context: "user", initialValue: u }); render() { return lh\`<slot></slot>\`; } } customElements.define("l-app", A);` + jodsKid,
    async () => { const w = () => new Promise((r) => setTimeout(r, 40)), k = document.querySelector("jods-kid"), a = k.textContent; U.name = "Bob"; await w(); return [a, k.textContent]; }],
];
// 3. Child does not know the parents: three kinds, one of them a plain div
const kinds = (up, find) => J + `
const V = (n) => store({ n });
for (const t of ["x-form", "x-wizard", "div"]) for (const el of document.querySelectorAll(t)) { const s = V(t); ${up} }
class F extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } } F.define("x-field");`;
const kh = "<x-form><x-field></x-field></x-form><x-wizard><x-field></x-field></x-wizard><div><x-field></x-field></div>";
const kf = () => [...document.querySelectorAll("x-field")].map((e) => e.textContent).join();
const kindCases = [
  ["3 kinds: consume", kh, kinds('provide(el, "form", s);', 'consume(this, "form")'), kf],
  ["3 kinds: ancestor by list of tags", kh, kinds("el.form = s;", 'ancestor(this, "x-form,x-wizard")?.form'), kf],
  ["3 kinds: ancestor by marker attribute", kh, kinds('el.form = s; el.toggleAttribute("data-form", true);', 'ancestor(this, "[data-form]")?.form'), kf],
];
// 4. separate bundles (two script files, each with its own jods)
const sep = (find, imp = "") => [J + `class App extends JodsElement { s = store({ n: 1 }); onconnect() { provide(this, "app", this.s); globalThis.S = this.s; } } App.define("x-app");`,
  J + imp + `class Kid extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } } Kid.define("x-kid");`];
const sepCases = [
  ["4 two bundles: consume", "<x-app><x-kid></x-kid></x-app>", sep('consume(this, "app")'), slotFn],
  ["4 two bundles: ancestor by tag", "<x-app><x-kid></x-kid></x-app>", sep('ancestor(this, "x-app")?.s'), slotFn],
  ["4 two bundles: ancestor by class (own copy)", "<x-app><x-kid></x-kid></x-app>", sep("ancestor(this, App)?.s", "class App extends JodsElement {}\n"), slotFn],
];
// 5. order: child defined first (lazy parent)
const late = (find) => J + `class Kid extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } } Kid.define("x-kid");
await new Promise(r => setTimeout(r, 20)); class App extends JodsElement { s = store({ n: 1 }); onconnect() { provide(this, "app", this.s); globalThis.S = this.s; } } App.define("x-app");`;
const lateCases = [["5 parent loads later: consume", "<x-app><x-kid></x-kid></x-app>", late('consume(this, "app")'), slotFn], ["5 parent loads later: ancestor by tag", "<x-app><x-kid></x-kid></x-app>", late('ancestor(this, "x-app")?.s'), slotFn]];
// 6. React 19 around
const react = (up, find) => J + `import { createElement as h, useLayoutEffect, useRef } from "react"; import { createRoot } from "react-dom/client";
const s = store({ n: 1 }); globalThis.S = s;
class Kid extends JodsElement { render() { const s = ${find}; return html\`\${s ? s.n : "none"}\`; } } Kid.define("x-kid");
class Card extends JodsElement { static shadow = true; render() { return html\`<slot></slot>\`; } } Card.define("x-card");
function App() { const r = useRef(); useLayoutEffect(() => { const el = r.current; ${up} }, []); return h("div", { ref: r, "data-app": "" }, h("x-card", null, h("x-kid", ${find === "this.s" ? "{ s }" : "null"}))); }
createRoot(document.querySelector("#r")).render(h(App));`;
const reactCases = [["6 React div provides in layout effect", "<div id=r></div>", react('return provide(el, "app", s);', 'consume(this, "app")'), slotFn],
  ["6 provide on the React root before render()", "<div id=r></div>", react("", 'consume(this, "app")').replace("createRoot(", 'provide(document.querySelector("#r"), "app", s); createRoot('), slotFn],
  ["6 React: prop", "<div id=r></div>", react("", "this.s").replace('class Kid extends JodsElement {', 'class Kid extends JodsElement { static props = { s: null };'), slotFn]];
// 7. an element of the same kind around it (tree)
const tree = (find) => J + `class Nd extends JodsElement { s = store({ depth: 0 }); onconnect() { provide(this, "node", this.s); const p = ${find}; this.s.depth = p ? p.depth + 1 : 0; this.title = this.s.depth; } } Nd.define("x-node");`;
const tf = () => [...document.querySelectorAll("x-node")].map((e) => e.title).join();
const treeCases = [["7 same kind nested: consume (want 0,1,2)", "<x-node><x-node><x-node></x-node></x-node></x-node>", tree('consume(this, "node")'), tf], ["7 same kind nested: ancestor", "<x-node><x-node><x-node></x-node></x-node></x-node>", tree("ancestor(this, Nd)?.s"), tf]];
require("./run.cjs").run([...slotCases, ...lit, ...kindCases, ...sepCases, ...lateCases, ...reactCases, ...treeCases]);
