// node shared/focus.mjs: what the user has in hand (focus, typed text, an open <details>, events) while the page redraws.
import { createRequire } from "node:module"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const lab = join(dirname(fileURLToPath(import.meta.url)), ".."), need = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json")), { build } = need("esbuild"), { chromium } = need("playwright-core");
const app = `import { store, html, mount } from "lib";
const s = window.s = store({ n: 0, rows: [{ id: 1 }, { id: 2 }, { id: 3 }] }); window.log = [];
mount(document.body, () => html\`<p>\${s.n}</p><div @click=\${() => log.push("outer " + s.n)}>\${s.rows.map((row) => html\`<section key=\${row.id}><input class="free"><input type="checkbox"><details><summary>x</summary>y</details>
<button @click=\${(e) => { e.stopPropagation(); log.push("inner " + row.id); }}>b</button><i @click=\${() => log.push("i " + row.id)}>i</i><u @focusin=\${() => log.push("focusin")} @focus=\${() => log.push("focus")} tabindex="0">u</u></section>\`)}</div>\`);`;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
for (const v of (process.argv[2] || "tiny,morph,vdom,domstate").split(",")) {
  const r = await build({ stdin: { contents: app, resolveDir: lab }, bundle: true, format: "esm", write: false, plugins: [{ name: "lib", setup: (b) => b.onResolve({ filter: /^lib$/ }, () => ({ path: join(lab, "v", v, "lib.js") })) }] });
  const p = await b.newPage(); await p.addScriptTag({ type: "module", content: r.outputFiles[0].text }); await p.waitForFunction(() => window.s);
  const res = await p.evaluate(async () => {
    const tick = () => new Promise((r) => setTimeout(r, 5)), q = (sel) => document.querySelector("section:nth-of-type(2) " + sel), out = {};
    const input = q(".free"), box = q("[type=checkbox]"), details = q("details");
    input.focus(); input.value = "typed"; input.setSelectionRange(2, 3); box.checked = true; details.open = true;
    const state = () => [document.activeElement === input && "focus", input.isConnected && input.value === "typed" && input.selectionStart === 2 && "text", box.checked && "checked", details.open && "open"].filter(Boolean).join(" ") || "lost all";
    s.n++; await tick(); out.redraw = state();
    s.rows.unshift({ id: 9 }); await tick(); out.rowAbove = state();
    s.rows.shift(); await tick(); out.rowAboveRemoved = state();
    s.rows.reverse(); await tick(); out.reverse = state();
    log.length = 0; q("button").click(); q("i").click(); q("u").focus(); out.events = log.join(", ");
    return out;
  });
  console.log(v, JSON.stringify(res, null, 1)); await p.close();
}
await b.close();
