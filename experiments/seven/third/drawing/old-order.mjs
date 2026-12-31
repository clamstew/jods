import { createRequire } from "node:module";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild"), { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
for (const old of [0, 1]) for (const first of ["row", "list"]) {
  const src = old ? T + "/old623/dist/" : T + "/dist/", alias = { "jods/html/hydrate": src + "html-hydrate.js", "jods/element": src + "element.js", jods: src + "index.js" };
  const r = await build({ stdin: { contents: `import { html } from "jods/html/hydrate"; import { JodsElement } from "jods/element"; import { store } from "jods"; const s = window.s = store({ rows: [{ t: "Milk", tags: ["x", "y"] }] });
    class R extends JodsElement { static hydrate = true; static props = { row: null }; render({ row } = this) { row = this.row; return html\`<b>\${row?.t}</b>\${row?.tags.map((t) => html\`<i>\${t}</i>\`)}<input value=\${row?.t}>\`; } }
    class A extends JodsElement { static hydrate = true; render() { return html\`\${s.rows.map((r) => html\`<my-row .row=\${r}></my-row>\`)}\`; } }
    ${first === "row" ? 'R.define("my-row"); A.define("my-list");' : 'A.define("my-list"); R.define("my-row");'}`, resolveDir: X }, bundle: true, write: false, format: "iife", target: "es2022", alias, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"production"' } });
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("PAGE", e.message.slice(0, 300)));
  await p.setContent(`<!doctype html><body><my-list><my-row><b>Milk</b><i>x</i><i>y</i><input value="Milk"></my-row></my-list></body>`); await p.fill("input", "typed"); await p.evaluate(() => { window.i = document.querySelector("input"); });
  await p.addScriptTag({ content: r.outputFiles[0].text }); await new Promise((r) => setTimeout(r, 50));
  console.log(old ? "6.2.3" : "7.0", "define", first, "first:", await p.evaluate(() => [document.querySelector("input") === i ? "same field" : "NEW FIELD", document.querySelector("input").value, document.activeElement === i ? "focus" : "no focus", document.body.innerHTML].join(" | "))); await p.close();
}
await b.close();
