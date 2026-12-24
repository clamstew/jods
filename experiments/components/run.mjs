// node run.mjs [folder with node_modules/gpt-tokenizer]: every form in Chrome, then lines, tokens, changed lines and bytes
import { createRequire } from "node:module"; import { gzipSync } from "node:zlib"; import { fileURLToPath } from "node:url"; import { forms, steps } from "./steps.mjs";
const here = fileURLToPath(new URL(".", import.meta.url)), need = createRequire((process.env.LAB_MODULES || "/tmp/jods-bench") + "/package.json"), { build } = need("esbuild"), { chromium } = need("playwright-core");
let encode; try { ({ encode } = createRequire((process.argv[2] || here) + "/x.js")("gpt-tokenizer")); } catch { encode = (s) => s.match(/\w+|[^\s\w]/g); console.log("no gpt-tokenizer: words and signs instead of tokens"); }
const src = here + "../../src/", alias = { "jods/element": src + "element/index.ts", "jods/html": src + "html/index.ts", jods: src + "index.ts" };
const bundle = async (code, minify) => (await build({ stdin: { contents: code, resolveDir: here }, bundle: true, minify, format: "esm", write: false, alias, define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" } })).outputFiles[0].text;
const page = (f, i) => `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; ${/^(short|grows)\(/m.test(f.code[i]) ? `import { ${f.code[i].match(/^(short|grows)/m)[0]} } from "./define.js";` : ""}
const team = (window.team = store({ users: [{ id: 1, name: "Ann", about: "A" }, { id: 2, name: "Bo", about: "B" }], online: [2] }));
${f.code[i]}
class ThePage extends JodsElement { render() { return html\`\${team.users.map((user) => html\`<div key=\${user.id}>${f.use}</div>\`)}\`; } }
ThePage.define("the-page"); document.body.append(document.createElement("the-page")); window.openCard = (i) => ${f.open};`;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const lines = (c) => c.split("\n").length, diff = (a, b) => { const left = a.split("\n").map((x) => x.trim()); let n = 0; for (const l of b.split("\n").map((x) => x.trim())) { const k = left.indexOf(l); k < 0 ? n++ : left.splice(k, 1); } return n + left.length; };
for (const [name, f] of Object.entries(forms)) for (let i = 0; i < 5; i++) {
  const p = await browser.newPage(), errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.setContent("<body></body>"); await p.addScriptTag({ type: "module", content: await bundle(page(f, i)) });
  const got = await p.evaluate(async (i) => {
    const tick = () => new Promise((r) => setTimeout(r, 5)), look = () => [...document.querySelectorAll("the-page div")].map((d) => d.textContent.replace(/\s+/g, "")).join(), out = [], buttons = () => document.querySelectorAll("button"), esc = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await tick(); out.push(look()); team.users[0].name = "Amy"; await tick(); out.push(look());
    if (i > 0) { team.online = [1]; await tick(); out.push(look()); }
    if (i > 1) { buttons()[0].click(); await tick(); out.push(look()); team.users.reverse(); await tick(); out.push(look()); team.users.reverse(); await tick(); }
    if (i > 2) { esc(); await tick(); out.push(look()); buttons()[1].click(); await tick(); out.push(look()); esc(); await tick(); }
    if (i > 3) { openCard(1); await tick(); out.push(look()); }
    if (i > 1) { if (i > 3) esc(); await tick(); const u = team.users[0]; if (i < 3) out.push("-"); else { buttons()[0].click(); await tick(); } team.users.shift(); await tick(); team.users.unshift(u); await tick(); out.push("removed and back: " + look()); }
    return out;
  }, i);
  const c = f.code[i], base = `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; window.a = [store, JodsElement, html];`;
  const size = async (x) => gzipSync(await bundle(x, true), { level: 9 }).length;
  console.log(name.padEnd(20), (i + 1 + " " + steps[i]).padEnd(24), "lines", String(lines(c)).padStart(2), "tokens", String(encode(c).length).padStart(3), "changed", String(i ? diff(f.code[i - 1], c) : 0).padStart(2), "bytes", await size(page(f, i)), errors.length ? "ERROR " + errors[0].slice(0, 200) : "", i > 1 || process.env.ALL ? got.join(" | ") : got.join(" | "));
  await p.close();
}
await browser.close();
