import { createRequire } from "node:module";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild");
const { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
for (const old of [0, 1]) {
  const src = old ? T + "/old623/dist/" : T + "/dist/", alias = { "jods/html/hydrate": src + (old ? "html-hydrate.js" : "html-hydrate.dev.js"), "jods/html": src + "html.js", "jods/element": src + "element.js", jods: src + "index.js" };
  const r = await build({ stdin: { contents: `import { html as H, render as PR } from "jods/html"; import * as Y from "jods/html/hydrate"; import { JodsElement } from "jods/element"; import * as J from "jods"; window.L = { H, PR, html: Y.html, render: Y.render ?? ((root, r) => r[Symbol.for("jods.render")](root)), JodsElement, J };`, resolveDir: X }, bundle: true, write: false, format: "iife", target: "es2022", alias, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"development"' } });
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("PAGE", e.message.slice(0, 300))); p.on("console", (m) => console.log("  [console]", m.text().slice(0, 200)));
  await p.setContent("<!doctype html><body></body>"); await p.addScriptTag({ content: r.outputFiles[0].text });
  console.log(old ? "6.2.3" : "7.0");
  const out = await p.evaluate(async () => {
    const { html, render, H, PR } = L, out = [];
    const cases = {
      "table, rows without tbody": [(h, v) => h`<table>${v.map((x) => h`<tr key=${x}><td>${x}</td></tr>`)}</table>`, ["a", "b"], ["a", "b", "c"]],
      "table, head and rows without tbody": [(h, v) => h`<table><thead><tr><th>A</th></tr></thead>${v.map((x) => h`<tr><td>${x}</td></tr>`)}</table>`, ["a", "b"], ["b"]],
      "table, first row fixed": [(h, v) => h`<table><tr><th>A</th></tr>${v.map((x) => h`<tr><td>${x}</td></tr>`)}</table>`, ["a", "b"], ["b", "c", "d"]],
      "table with tbody": [(h, v) => h`<table><tbody>${v.map((x) => h`<tr><td>${x}</td></tr>`)}</tbody></table>`, ["a", "b"], ["b"]],
      "noscript": [(h, v) => h`<p>${v}</p><noscript><b>no</b></noscript>`, "a", "b"],
      "p with a list in it": [(h, v) => h`<p>${v.map((x) => h`<ul><li>${x}</li></ul>`)}</p>`, ["a"], ["b"]],
      "a in a": [(h, v) => h`<a href="#">${h`<b>${v}</b>`}</a>`, "a", "b"],
      "button in button": [(h, v) => h`<button>${h`<div>${v}</div>`}</button>`, "a", "b"],
      "select, option with markup": [(h, v) => h`<select>${v.map((x) => h`<option>${x}</option>`)}<hr></select>`, ["a"], ["b"]],
      "input in table cell": [(h, v) => h`<table><tr><td><input value=${v}></td></tr></table>`, "a", "b"],
      "p with hr": [(h, v) => h`<p>${v}<hr></p>`, "a", "b"],
      "math": [(h, v) => h`<math><mi>${v}</mi></math>`, "a", "b"],
      "svg lists": [(h, v) => h`<svg>${v.map((x) => h`<g><text>${x}</text></g>`)}</svg>`, ["a", "b"], ["b"]],
      "svg camel": [(h, v) => h`<svg><linearGradient id="g"><stop offset=${v}></stop></linearGradient><foreignObject><div>${v}</div></foreignObject></svg>`, "1", "0"],
      "li no ul": [(h, v) => h`<li>${v}</li>`, "a", "b"],
      "tr as the root in tbody": [(h, v) => h`<tr><td>${v}</td></tr>`, "a", "b", "tbody"],
      "style": [(h, v) => h`<style>b { color: red }</style><b>${v}</b>`, "a", "b"],
      "script": [(h, v) => h`<script type="application/json">{"a":1}</` + "script>", "a", "b"],
      "dialog": [(h, v) => h`<dialog ?open=${v}><p>${v}</p></dialog>`, true, false],
      "iframe": [(h, v) => h`<iframe srcdoc=${v}></iframe>`, "a", "b"],
      "video": [(h, v) => h`<video controls><source src=${v}></video>`, "a", "b"],
      "form in form": [(h, v) => h`<form>${h`<input value=${v}>`}</form>`, "a", "b"],
      "ruby": [(h, v) => h`<ruby>${v}<rp>(</rp><rt>x</rt></ruby>`, "a", "b"],
      "textarea in it": [(h, v) => h`<textarea>${v}</textarea>`, "a", "b"],
      "object with toString": [(h, v) => h`<p>${v}</p>`, new Date(0), new Date(1)],
      "bigint": [(h, v) => h`<p>${v}</p>`, 10n, 11n],
      "set": [(h, v) => h`<p>${v}</p>`, new Set(["a"]), new Set(["b"])],
    };
    for (const [name, [t, a, b, tag = "main"]] of Object.entries(cases)) {
      try {
        const server = document.createElement(tag); PR(server, t(H, a)); const sent = server.innerHTML;
        const root = document.createElement(tag); document.body.replaceChildren(root); root.innerHTML = sent; const before = [...root.querySelectorAll("*")];
        render(root, t(html, a)); const lost = before.filter((e) => !root.contains(e)).length;
        render(root, t(html, b)); const want = document.createElement(tag); PR(want, t(H, b));
        out.push(`${lost ? "LOST " + lost + "/" + before.length : "kept " + before.length} ${want.innerHTML === root.innerHTML ? "right" : "WRONG is " + root.innerHTML + " right " + want.innerHTML}  ${name}`);
      } catch (e) { out.push("ERROR " + name + " " + e.message); }
    }
    return out;
  });
  console.log(out.join("\n"));
}
await b.close();
