const out = []; const T = async (n, f) => { try { out.push(n + ": " + JSON.stringify(await f())); } catch (e) { out.push(n + " THROWS " + e.stack.split("\n").slice(0, 3).join(" | ")); } };
const box = () => { const d = document.createElement("div"); a.append(d); return d; };
customElements.define("my-btn", class extends HTMLButtonElement { set label(v) { this._l = v; this.textContent = "L" + v; } get label() { return this._l; } }, { extends: "button" });
await T("is= jods", () => { const b = box(); const d = (x) => render(b, html`<button is="my-btn" .label=${x}></button>`); d(1); const r = [b.innerHTML]; d(2); r.push(b.innerHTML); return r; });
if (window.L) await T("is= lit", () => { const b = box(); const d = (x) => L.render(L.html`<button is="my-btn" .label=${x}></button>`, b); d(1); const r = [b.innerHTML]; d(2); r.push(b.innerHTML); return r; });
await T("fragment", () => { const b = box(); const f = document.createDocumentFragment(); f.append("a", document.createElement("i"), "b"); const d = (n) => render(b, html`<p>${n}${f}${n}</p>`); d(1); const r = [b.innerHTML]; d(2); r.push(b.innerHTML); d(3); r.push(b.innerHTML); return r; });
await T("same node in two holes, then one", () => { const b = box(); const n = document.createElement("i"); const d = (x, y) => render(b, html`<p>${x ? n : "-"}</p><p>${y ? n : "-"}</p>`); const r = []; for (const [x, y] of [[1, 0], [0, 1], [1, 1], [1, 0], [1, 1], [0, 1], [0, 0], [1, 0]]) { d(x, y); r.push(b.textContent + (b.querySelector("i") ? [...b.querySelectorAll("p")].findIndex((p) => p.contains(n)) : "none")); } return r; });
await T("render into a fragment, a shadow root, body-like", () => { const f = document.createDocumentFragment(); render(f, html`<i>${1}</i>`); render(f, html`<i>${2}</i>`); const b = box(); const s = b.attachShadow({ mode: "open" }); render(s, html`${1}<i>${1}</i>`); return [f.textContent, s.innerHTML]; });
await T("fragment that was put into the page, drawn again", () => { const f = document.createDocumentFragment(); const d = (x) => render(f, html`<i>${x}</i>`); d(1); const b = box(); b.append(f); d(2); return [b.innerHTML, f.textContent]; });
await T("a list in a list changes its depth", () => { const b = box(); const d = (v) => render(b, html`<p>${v}</p>`); const r = []; for (const v of [[1, [2, 3]], [[1, 2], 3], 1, [[[]]], [[1]], null, [null, [html`<i>x</i>`]], html`<i>y</i>`]) { d(v); r.push(b.innerHTML); } return r; });
await T("handler takes itself away, and is another one in the same event", () => { const b = box(), log = []; let h1 = () => { log.push("a"); d(() => log.push("b")); }; const d = (h) => render(b, html`<div @x=${h}><i @x=${h}></i></div>`); d(h1); b.querySelector("i").dispatchEvent(new Event("x", { bubbles: true })); d(null); b.querySelector("i").dispatchEvent(new Event("x", { bubbles: true })); return log; });
await T("attribute names", () => { const b = box(); render(b, html`<svg viewBox=${"0 0 1 1"} preserveAspectRatio="${"none"}"><path d=${"M0 0"} stroke-width=${1} /></svg><div data-fooBar=${1} ARIA-Label=${"x"} on:x=${1} [y]=${2} (z)=${3} #r=${4} :b=${5} a.b=${6} $c=${7} *d=${8}></div>`); return b.innerHTML; });
if (window.L) await T("attribute names lit", () => { const b = box(); L.render(L.html`<div data-fooBar=${1} ARIA-Label=${"x"} on:x=${1} [y]=${2} (z)=${3} #r=${4} :b=${5} a.b=${6} $c=${7} *d=${8}></div>`, b); return b.innerHTML; });
await T("newlines and tabs in tags", () => { const b = box(); render(b, html`<div
	class
	=
	"${1} x"
	title='${"t"}'><!-- it's ${1} --><p class=a${1}>${"<!-- x -->"}</p></div>`); return b.innerHTML; });
await T("quotes in comments and texts around tags", () => { const b = box(); render(b, html`<!-- don't --><p title="${1}">it's ${2} "q" <b class='${3}'>'</b> > ${4} < ${5}</p><!--${6}--><!---->${7}`); return b.innerHTML; });
await T("script and style", () => { const b = box(); render(b, html`<style>.a > .b { color: ${"red"} } /* " */</style><p class=${1}>${2}</p><script type=x>if (a < b) { "${3}" }</script><p class='${4}'>${5}</p><style .textContent=${"i{}"}></style><title .textContent=${"t"}></title>`); return b.innerHTML; });
return out.join("\n");
