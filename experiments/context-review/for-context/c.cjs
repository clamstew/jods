const { run } = require("./run.cjs");
const J = `import { store } from "jods"; import { JodsElement } from "jods/element"; import { provide, consume } from "jods/context";\n`;
(async () => {
  const { parseHTML } = await import("linkedom");
  const { document, Event } = parseHTML("<html><body><div id=h></div></body></html>");
  const h = document.querySelector("#h"), r = h.attachShadow({ mode: "open" }), k = document.createElement("i"); r.append(k);
  let n = 0; h.addEventListener("x", () => n++); k.dispatchEvent(new Event("x", { bubbles: true, composed: true })); console.log("linkedom: plain composed event reaches the host:", n);
  const { encode } = await import("gpt-tokenizer"), t = (s) => encode(s).length;
  console.log("tokens slot: context", t('provide(this, "scope", this.s, { signal: this.signal });\nconsume(this, "scope")'), "forward by outer", t('get scope() { return this.root.querySelector("x-scope")?.s; }\nancestor(this, "x-page")?.scope'), "| 3 kinds: context", t('provide(el, "form", s);\nconsume(this, "form")'), "marker", t('el.form = s; el.toggleAttribute("data-form", true);\nancestor(this, "[data-form]")?.form'), "| lit: context", t('provide(this, "user", { name: "Ann" });'), "by hand", t('this.addEventListener("context-request", (e) => { if (e.context === "user") { e.stopImmediatePropagation(); e.callback({ name: "Ann" }); } });'));
  await run([["same kind, consume BEFORE provide", "<x-node><x-node><x-node></x-node></x-node></x-node>", J + `class Nd extends JodsElement { s = store({ depth: 0 }); onconnect() { const p = consume(this, "node"); provide(this, "node", this.s, { signal: this.signal }); this.title = this.s.depth = p ? p.depth + 1 : 0; } } Nd.define("x-node");`, () => [...document.querySelectorAll("x-node")].map((e) => e.title).join()]]);
})();
