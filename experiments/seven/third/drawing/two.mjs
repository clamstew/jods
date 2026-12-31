import { createRequire } from "node:module";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild");
const { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
const src = T + "/dist/", alias = { "jods/html/hydrate": src + "html-hydrate.dev.js", "jods/html": src + "html.js", "jods/element": src + "element.dev.js", "jods/history": src + "history.js", jods: src + "index.dev.js" };
const r = await build({ stdin: { contents: `import { html as H, render as PR } from "jods/html"; import { html, render } from "jods/html/hydrate"; import { JodsElement, define } from "jods/element"; import * as J from "jods"; import { history } from "jods/history"; window.L = { H, PR, html, render, JodsElement, define, J, history };`, resolveDir: X }, bundle: true, write: false, format: "iife", target: "es2022", alias, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"development"' } });
const p = await b.newPage(); p.on("pageerror", (e) => console.log("PAGE", e.message.slice(0, 300))); p.on("console", (m) => console.log("  [console]", m.text().slice(0, 250)));
await p.setContent("<!doctype html><body></body>"); await p.addScriptTag({ content: r.outputFiles[0].text });
const out = await p.evaluate(async () => {
  const { html, render, H, PR, JodsElement, define, J, history } = L, out = [], wait = (ms = 0) => new Promise((r) => setTimeout(r, ms)), say = (n, ...x) => out.push(n + ": " + x.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(" | "));
  const show = (h) => { document.body.replaceChildren(); const m = document.createElement("main"); m.setHTMLUnsafe(h); document.body.append(m); return m; };
  { // a copy of an element that was taken over
    const s = J.store({ n: 1, rows: ["a", "b"] });
    define("c-one", () => html`<button @click=${() => s.n++}>${s.n} x</button><ul>${s.rows.map((r) => html`<li key=${r}><c-two name=${r}></c-two></li>`)}</ul>`); define("c-two", { name: "" }, ({ name }) => html`<b>${name}${s.n}</b>`);
    const m = show("<c-one><button>1 x</button><ul><li><c-two name=a><b>a1</b></c-two></li><li><c-two name=b><b>b1</b></c-two></li></ul></c-one>");
    await wait(); const c = m.firstChild.cloneNode(true), kids = [...c.querySelectorAll("*")]; m.append(c); await wait(); c.querySelector("button").click(); await wait(); s.rows.reverse(); await wait();
    say("copy", kids.every((k) => c.contains(k)), m.innerHTML);
    const snap = document.body.cloneNode(true); s.n = 7; await wait(); document.documentElement.replaceChild(snap, document.body); await wait(); s.n = 8; await wait(); say("body copied and put back", document.body.innerHTML);
  }
  { // the same result object twice, two containers
    const s = J.store({ n: 1 }), t = html`<p>${s.n}</p>`, a = show("<p>1</p>"), pa = a.firstChild; render(a, t); render(a, t); const x = document.createElement("div"); x.innerHTML = "<p>1</p>"; const px = x.firstChild; render(x, t); say("same result, two places", a.innerHTML, x.innerHTML, pa === a.firstChild, px === x.firstChild);
  }
  { // styles in the declarative shadow root
    const s = J.store({ n: 1 }); class S1 extends JodsElement { static shadow = true; static styles = "b { color: red }"; render() { return html`<b>${s.n}</b>`; } } S1.define("s-one");
    const m = show(`<s-one><template shadowrootmode="open"><style>b { color: red }</style><b>1</b></template></s-one>`); await wait(); say("static styles, and <style> from the server", m.firstChild.shadowRoot.innerHTML);
  }
  { // child defined first, a list in it
    const row = J.store({ rows: [{ t: "Milk", tags: ["x", "y"] }] });
    const m = show(`<p-app><p-row><b>Milk</b><i>x</i><i>y</i><input value="typed"></p-row></p-app>`), i = m.querySelector("input"); i.value = "somebody typed"; i.focus();
    class PR1 extends JodsElement { static props = { row: null }; render({ row }) { return html`<b>${row?.t}</b>${row?.tags.map((t) => html`<i>${t}</i>`)}<input value=${row?.t}>`; } } PR1.define("p-row");
    define("p-app", () => html`${row.rows.map((r) => html`<p-row .row=${r}></p-row>`)}`); await wait();
    say("child before parent", m.innerHTML, m.querySelector("input") === i, m.querySelector("input").value, document.activeElement === i);
  }
  { // rows that throw while they are taken over
    const s = J.store({ a: 1 }), m = show("<e-one><b>1</b></e-one>"); let bad = true; define("e-one", () => { if (s.a && bad) throw Error("first"); return html`<b>${s.a}</b>`; }); await wait(); const was = m.querySelector("b"); bad = false; s.a = 2; await wait(); say("error first", m.innerHTML, was === m.querySelector("b"));
  }
  { // undo after it
    const s = J.store({ rows: [{ id: 1, t: "a" }, { id: 2, t: "b" }] }), h = history(s), m = show("<u-one><ul><li>a <input></li><li>b <input></li></ul></u-one>"), li = [...m.querySelectorAll("li")];
    define("u-one", () => html`<ul>${s.rows.map((r) => html`<li key=${r.id}>${r.t} <input></li>`)}</ul>`); await wait(); m.querySelectorAll("input")[1].value = "typed"; s.rows.shift(); await wait(); h.undo(); await wait(); h.redo(); await wait(); h.undo(); await wait(); say("undo", m.innerHTML, li[1] === m.querySelectorAll("li")[1], m.querySelectorAll("input")[1].value);
  }
  { // text at the edges, a component between
    const s = J.store({ a: "x", b: null }), m = show("<main>x<br></main>"); const r = () => render(m.firstChild, html`${s.a}${s.b}<br>${s.b}`); r(); s.b = html`<i>1</i>`; }
  { // a frame around: slot elements moved by a component that wraps its children before the parent
    customElements.define("w-rap", class extends HTMLElement { connectedCallback() { if (!this.done) { this.done = 1; const d = document.createElement("div"); d.append(...this.childNodes); this.append(d); } } });
    const m = show("<w-rap><p>1</p></w-rap>"); const s = J.store({ n: 1 }); const go = () => render(m, html`<w-rap><p>${s.n}</p></w-rap>`); go(); s.n = 2; go(); say("a component that wraps what is in it", m.innerHTML);
    const m2 = document.createElement("main"); document.body.append(m2); const g2 = () => PR(m2, H`<w-rap><p>${s.n}</p></w-rap>`); s.n = 1; g2(); s.n = 2; g2(); say("  the same without a server", m2.innerHTML);
  }
  { // many rows
    const rows = Array.from({ length: 5000 }, (_, i) => i), m = show(`<ul>${rows.map((i) => `<li>${i} of 5000</li>`).join("")}</ul>${rows.join(" ")}`); const f = m.querySelector("li"); const t0 = performance.now(); render(m, html`<ul>${rows.map((i) => html`<li key=${i}>${i} of ${5000}</li>`)}</ul>${rows.map((i) => [i, " "])}`); say("5000 rows", f === m.querySelector("li"), performance.now() - t0 < 1500);
  }
  return out;
});
console.log(out.map((x) => x.slice(0, 900)).join("\n")); await b.close();
