const { chromium } = require("playwright"), esbuild = require("esbuild"), fs = require("fs"), zlib = require("zlib");
const kinds = ["context", "ancestor", "closest", "global", "parent", "oneslot"];
const T = (kind, w, names) => kind === "oneslot"
  ? `<x-tabs data-w="${w}">${names.map((n) => `<section id="${n}" title="${n}">text ${n}</section>`).join("")}</x-tabs>`
  : `<x-tabs data-w="${w}">${names.map((n) => `<x-tab group="${w}" name="${n}">${n}</x-tab>`).join("")}${names.map((n) => `<x-panel group="${w}" name="${n}">text ${n}</x-panel>`).join("")}</x-tabs>`;
(async () => {
  const tok = await import("gpt-tokenizer").then((m) => m.encode).catch(() => (s) => ({ length: NaN }));
  const browser = await chromium.launch(), rows = [];
  for (const kind of kinds) {
    const files = ["tabs", "tab", "panel"].map((f) => `${kind}/${f}.js`).filter((f) => fs.readFileSync(f, "utf8").trim());
    const src = files.map((f) => fs.readFileSync(f, "utf8")).join(""), row = { kind, lines: src.split("\n").filter((l) => l.trim()).length, tokens: tok(src).length };
    for (const order of ["parent first", "child first"]) {
      const list = order === "parent first" ? files : [...files].reverse();
      const code = esbuild.buildSync({ stdin: { contents: list.map((f) => `import "./${f}";`).join("\n") + `\nimport { JodsElement } from "jods/element"; import { html } from "jods/html"; class Box extends JodsElement { static shadow = true; render() { return html\`${T(kind, "inner", ["mail", "phone"])}\`; } } Box.define("settings-box");`, resolveDir: __dirname }, bundle: true, write: false, format: "esm", minify: true, define: { "process.env.NODE_ENV": '"production"' } }).outputFiles[0].text;
      row.gz ??= zlib.gzipSync(code, { level: 9 }).length;
      const page = await browser.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message.slice(0, 70)));
      // the usual page: HTML is there first, the script comes after (upgrade)
      await page.setContent(`<body>${T(kind, "a", ["one", "two"])}${T(kind, "b", ["one", "two"])}<settings-box></settings-box><script type="module">${code}</script>`);
      await page.waitForTimeout(60);
      const see = (sel) => page.evaluate(([w]) => { const root = document.querySelector(`[data-w="${w}"]`) || document.querySelector("settings-box").shadowRoot.querySelector(`[data-w="${w}"]`);
        const vis = (el) => el.checkVisibility() && [...(el.shadowRoot?.querySelectorAll("div") || [])].every((d) => !d.hidden);
        const panels = [...root.children].filter((e) => /PANEL|SECTION/.test(e.tagName)), open = panels.filter(vis).map((p) => p.getAttribute("name") || p.id).join("+");
        const btn = root.tagName && [...(root.querySelectorAll("x-tab").length ? root.querySelectorAll(":scope > x-tab") : [root])].flatMap((t) => [...t.shadowRoot.querySelectorAll("button")]);
        return open + "/" + btn.filter((b) => b.ariaSelected === "true").map((b) => (b.textContent.trim() || b.getRootNode().host.getAttribute("name"))).join("+"); }, [sel]);
      const click = (w, n) => page.evaluate(([w, n]) => { const root = document.querySelector(`[data-w="${w}"]`) || document.querySelector("settings-box").shadowRoot.querySelector(`[data-w="${w}"]`);
        const t = [...root.children].find((e) => e.tagName === "X-TAB" && e.getAttribute("name") === n); (t ? t.shadowRoot.querySelector("button") : [...root.shadowRoot.querySelectorAll("button")].find((b) => b.textContent.trim() === n)).click(); }, [w, n]).then(() => page.waitForTimeout(30));
      const out = [], ok = async (name, f, want) => { let g; try { g = await f(); } catch (e) { g = "threw " + e.message.split("\n")[0].slice(0, 60); } if (g !== want) out.push(`${name}: ${g}`); };
      await ok("start", () => see("a"), "one/one"); await click("a", "two").catch(() => {});
      await ok("click", () => see("a"), "two/two"); await ok("other widget stays", () => see("b"), "one/one");
      await click("inner", "phone").catch(() => {}); await ok("in a shadow root", () => see("inner"), "phone/phone");
      await page.evaluate(([kind]) => { const r = document.querySelector('[data-w="b"]'); r.insertAdjacentHTML("beforeend", kind === "oneslot" ? '<section id="new" title="new">text new</section>' : '<x-tab group="b" name="new">new</x-tab><x-panel group="b" name="new">text new</x-panel>'); }, [kind]);
      await page.waitForTimeout(40); await click("b", "new").catch(() => {}); await ok("tab added later", () => see("b"), "new/new");
      if (kind !== "oneslot") { // move tab+panel "new" from b to a (group follows only if the author changes it)
        await page.evaluate(() => { const [a, b] = ["a", "b"].map((w) => document.querySelector(`[data-w="${w}"]`)); for (const e of [...b.children].filter((e) => e.getAttribute("name") === "new")) { e.setAttribute("group", "a"); a.append(e); } });
        await page.waitForTimeout(40); await ok("moved to another widget", () => see("a"), "two/two"); await click("a", "new").catch(() => {}); await ok("then clicked", () => see("a"), "new/new");
      }
      // a widget inside a panel of a widget
      await page.evaluate(([k, inner]) => { const d = document.createElement("div"); d.innerHTML = inner; document.body.append(d); const p = d.querySelector(k === "oneslot" ? "section" : "x-panel"); p.append(d.querySelector('[data-w="n2"]')); }, [kind, T(kind, "n1", ["one", "two"]) + T(kind, "n2", ["p", "q"])]);
      await page.waitForTimeout(40); await click("n2", "q").catch(() => {}); await ok("nested: inner", () => see("n2"), "q/q"); await ok("nested: outer stays", () => see("n1"), "one/one");
      row[order] = (out.length ? out.join("; ") : "all ok") + (errors.length ? "  ERR " + [...new Set(errors)].join("|") : "");
      await page.close();
    }
    rows.push(row); console.log(JSON.stringify(row));
  }
  await browser.close();
})();
