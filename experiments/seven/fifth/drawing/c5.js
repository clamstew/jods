const out = []; const T = async (n, f) => { try { out.push(n + ": " + JSON.stringify(await f())); } catch (e) { out.push(n + " THROWS " + e.stack.split("\n").slice(0, 4).join(" | ")); } };
await T("styles after another document and back", async () => {
  class SE extends JodsElement { static shadow = true; static styles = "b { color: rgb(1, 2, 3) }"; render() { return html`<b>x</b>`; } } define("s-e", SE);
  const e = document.createElement("s-e"); a.append(e); const c = () => getComputedStyle(e.shadowRoot.querySelector("b")).color; const r = [c()];
  const f = document.createElement("iframe"); document.body.append(f); f.contentDocument.body.append(e); r.push(f.contentWindow.getComputedStyle(e.shadowRoot.querySelector("b")).color); a.append(e); r.push(c()); await tick(); r.push(c(), e.shadowRoot.adoptedStyleSheets.length); return r; });
await T("light dom component with children of the outer template", async () => {
  define("l-card", { t: "x" }, ({ t }) => html`<h2>${t}</h2>`); const s = store({ n: 1, rows: [1, 2], t: "a" });
  define("l-app", () => html`<l-card .t=${s.t}>${s.n}${s.rows.map((x) => html`<i key=${x}>${x}</i>`)}</l-card><p>${s.n}</p>`);
  a.innerHTML = "<l-app></l-app>"; await tick(); const r = [a.innerHTML]; s.n++; s.rows.unshift(3); s.t = "b"; await tick(); r.push(a.innerHTML); s.rows = []; await tick(); s.rows = [5]; await tick(); r.push(a.innerHTML); return r; });
await T("slots", async () => {
  define("s-card", class extends JodsElement { static shadow = true; static props = { t: "x" }; render({ t }) { return html`<h2>${t}</h2><slot></slot><slot name=foot>none</slot>`; } }); const s = store({ n: 1, rows: [1, 2], t: "a", foot: false });
  define("s-app", () => html`<s-card .t=${s.t}>${s.n}${s.rows.map((x) => html`<i key=${x}>${x}</i>`)}${s.foot && html`<em slot=foot>f</em>`}</s-card>`);
  a.innerHTML = "<s-app></s-app>"; await tick(); const see = () => a.innerHTML + " " + [...a.querySelector("s-card").shadowRoot.querySelectorAll("slot")].map((x) => x.assignedNodes().map((n) => n.textContent).join()).join("/"); const r = [see()]; s.n++; s.rows.unshift(3); s.t = "b"; s.foot = true; await tick(); r.push(see()); s.foot = false; await tick(); r.push(see()); return r; });
await T("form-associated", async () => {
  define("f-in", class extends JodsElement { static formAssociated = true; static props = { value: "" }; internals = this.attachInternals(); render({ value }) { this.internals.setFormValue(value); return html`<input .value=${value} @input=${(e) => this.value = e.target.value}>`; } formResetCallback() { this.value = ""; } });
  const s = store({ v: "one" }); define("f-app", () => html`<form><f-in name=q .value=${s.v}></f-in><input name=w .value=${s.v}></form>`); a.innerHTML = "<f-app></f-app>"; await tick();
  const fd = () => [...new FormData(a.querySelector("form"))].join("&"); const r = [fd()]; s.v = "two"; await tick(); r.push(fd()); const i = a.querySelector("f-in input"); i.value = "typed"; i.dispatchEvent(new Event("input", { bubbles: true })); await tick(); r.push(fd()); a.querySelector("form").reset(); await tick(); r.push(fd()); return r; });
await T("lit around and inside", async () => {
  const s = store({ rows: [1, 2, 3], n: 0 }); define("j-in", { k: 0 }, ({ k }) => html`<b>${k}:${s.n}</b>`);
  class LE extends LitElement { static properties = { rows: {}, t: {} }; createRenderRoot() { return this; } render() { return L.html`<h1>${this.t}</h1>${(this.rows || []).map((k) => L.html`<j-in .k=${k}></j-in>`)}`; } } customElements.define("l-e", LE);
  class LS extends LitElement { static properties = { t: {} }; render() { return L.html`<h1>${this.t}</h1><slot></slot>`; } } customElements.define("l-s", LS);
  define("j-app", () => html`<l-e .rows=${[...s.rows]} .t=${s.n}></l-e><l-s .t=${s.n}>${s.rows.map((k) => html`<j-in key=${k} .k=${k}></j-in>`)}</l-s>`); a.innerHTML = "<j-app></j-app>"; await tick();
  const see = () => a.innerHTML.replace(/<!--.*?-->/g, "") + a.querySelector("l-s").shadowRoot.querySelector("h1").textContent; const r = [see()]; s.rows.reverse(); s.n++; await tick(); await tick(); r.push(see()); s.rows = [2]; await tick(); await tick(); r.push(see()); return r; });
await T("jods renders into an element that Lit owns, and Lit into a hole's element", async () => { const s = store({ n: 0 }); define("j-box", () => html`<section>${s.n}<div id=lb></div></section>`); a.innerHTML = "<j-box></j-box>"; await tick(); L.render(L.html`<u>${1}</u>`, a.querySelector("#lb")); s.n++; await tick(); L.render(L.html`<u>${2}</u>`, a.querySelector("#lb")); return a.innerHTML.replace(/<!--.*?-->/g, ""); });
return out.join("\n");
