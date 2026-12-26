// What the hidden tests do not see: each kind of hole, wrong calls, sources of change without a call, focus, two tabs.
import { start } from "./lab.mjs";
const lab = await start(); let good = 0, bad = 0;
const check = (name, ok, more = "") => { ok ? good++ : (bad++, console.log("NOT RIGHT:", name, more)); };
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + " instead of " + JSON.stringify(b));
const mode = "development";
const html = (page) => page.evaluate(() => document.querySelector("#app").innerHTML);
{ // holes
  const page = await lab.page(`import { html, show, bind, draw, memo } from "plain";
    const s = window.s = { a: "x<b>", n: 1, on: true, off: false, list: ["p", "q"], none: null, rows: [{ id: 1, t: "one" }, { id: 2, t: "two" }, { id: 3, t: "three" }], pick: "b", options: ["a", "b", "c"], node: document.createElement("hr"), log: [], many: false, w: 30 };
    window.draw = draw;
    show("#app", () => html\`<!-- \${s.a} is not shown --><i title="a > \${s.a} b">\${s.a}</i>\${s.none}\${s.on}<u hidden=\${s.off} data-x=\${s.on} aria-pressed=\${s.off} class="c \${s.n} \${s.off}"></u>
      \${s.list}\${s.node}<em>\${s.many ? html\`<b>1</b><b>2</b>\` : "no"}</em>
      <select value=\${bind(s, "pick")}>\${s.options.map((o) => html\`<option key=\${o} value=\${o}>\${o}</option>\`)}</select>
      <svg viewBox="0 0 9 9">\${s.rows.map((r) => html\`<circle key=\${r.id} r=\${r.id} />\`)}<foreignObject>\${html\`<p>in</p>\`}</foreignObject></svg>
      <ul>\${s.rows.map((r) => html\`
        <li key=\${r.id}><input value=\${bind(r, "t")} /></li>
      \`)}</ul><button onclick=\${() => s.n++}>x</button><input id=chk type=checkbox checked=\${bind(s, "on")} @input=\${() => s.log.push(s.on)}><input type=range min=0 max=200 value=\${s.w + 100}><p>\${new Set(["s1", "s2"])}</p><a href=\${"/q"}/>\`);`, { mode });
  const h = await html(page);
  check("text is escaped", h.includes('<i title="a > x<b> b">x&lt;b&gt;</i>') || h.includes('title="a &gt; x&lt;b&gt; b"') , h); check("comment", !h.includes("is not shown"));
  check("attributes", /<u data-x="" aria-pressed="false" class="c 1 "><\/u>/.test(h), h.match(/<u[^]*?<\/u>/)?.[0]);
  check("list, node, iterable", h.includes("pq<hr>") && h.includes("<p>s1s2</p>"), h);
  eq("select", await page.$eval("select", (e) => e.value), "b"); eq("range", await page.$eval("input[type=range]", (e) => e.value), "130");
  eq("svg", await page.$$eval("circle", (a) => a.map((e) => e.namespaceURI.slice(-3) + e.getAttribute("r"))), ["svg1", "svg2", "svg3"]);
  eq("foreignObject", await page.$eval("foreignObject p", (e) => e.namespaceURI.slice(-5)), "xhtml");
  await page.click("button"); eq("onclick", await page.evaluate(() => document.querySelector("u").className), "c 2 ");
  await page.selectOption("select", "c"); eq("bound select", await page.evaluate(() => s.pick), "c");
  await page.click("#chk"); eq("a handler sees the bound value", await page.evaluate(() => s.log), [false]);
  await page.evaluate(() => { s.pick = "a"; s.many = true; s.none = "n"; s.list = []; s.on = "yes"; }); await page.waitForTimeout(150);
  const h2 = await html(page); check("changed without a call", h2.includes("<em><b>1</b><b>2</b></em>") && h2.includes('data-x="yes"') && (await page.$eval("select", (e) => e.value)) === "a", h2);
  await page.evaluate(() => { s.many = false; }); await page.waitForTimeout(150); check("back to a text", (await html(page)).includes("<em>no</em>"));
  // rows keep their node, focus and caret when they move
  for (const move of ["reverse()", "unshift(s.rows.pop())", "push(s.rows.shift())", "splice(1, 1)", "splice(0, 0, { id: 9, t: 'nine' })"]) {
    await page.evaluate(() => { s.rows = [1, 2, 3, 4].map((id) => ({ id, t: "row " + id })); draw(); const el = document.querySelectorAll("li input")[2]; el.focus(); el.setSelectionRange(1, 2); el.mark = 1; });
    const r = await page.evaluate((move) => { new Function("s", "s.rows." + move)(s); draw(); const el = document.activeElement; return [el.mark, el.value, el.selectionStart, el.selectionEnd, [...document.querySelectorAll("li input")].map((e) => e.value).join() === s.rows.map((r) => r.t).join()]; }, move);
    eq("focus after " + move, r, [1, "row 3", 1, 2, true]);
  }
  const shuffled = await page.evaluate(() => { let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, by = new Map(); for (let k = 0; k < 400; k++) { let rows = s.rows.filter(() => rnd() < 0.8); for (let i = 0; i < 3; i++) rows.splice(Math.floor(rnd() * (rows.length + 1)), 0, { id: 100 + k * 3 + i, t: "t" + k + i }); if (rnd() < 0.5) rows.sort(() => rnd() - 0.5); if (rnd() < 0.05) rows = []; s.rows = rows; draw(); const li = [...document.querySelectorAll("ul li")]; if (li.map((e) => e.firstChild.value).join() !== rows.map((r) => r.t).join()) return "wrong order at " + k; for (let i = 0; i < li.length; i++) { const was = by.get(rows[i].id); if (was && was !== li[i]) return "another node for a row at " + k; by.set(rows[i].id, li[i]); } for (const [id] of by) if (!rows.some((r) => r.id === id)) by.delete(id); } return "fine"; });
  eq("random lists", shuffled, "fine"); eq("no errors", page.errors, []); await page.close();
}
{ // each source of change, without a call to the library, after the page was quiet for 3 seconds
  const page = await lab.page(`import { html, show } from "plain"; let n = 0; window.log = {}; let from = 0, name = "";
    new MutationObserver(() => { if (name) log[name] = Math.round(performance.now() - from); name = ""; }).observe(document.querySelector("#app"), { characterData: true, subtree: true, childList: true });
    const hit = (k) => { from = performance.now(); name = k; n++; }; let word = "x", set = new Set(), local = matchMedia("(min-width: 500px)");
    show("#app", () => html\`<p>\${n} \${location.hash} \${localStorage.x} \${local.matches} \${navigator.onLine}</p>\`); const db = indexedDB.open("x"); await new Promise((d) => db.onsuccess = d);
    window.test = { timeout: () => setTimeout(() => hit("timeout"), 50), promise: async () => { await new Promise((d) => setTimeout(d, 30)); await null; await null; hit("promise"); }, fetch: async () => { const r = await fetch("/slow?ms=80"); const j = await r.json(); hit("fetch"); },
      worker: () => { const w = new Worker(URL.createObjectURL(new Blob(["setTimeout(() => postMessage(1), 40)"]))); w.onmessage = () => hit("worker"); }, channel: () => { const a = new BroadcastChannel("q"), b = new BroadcastChannel("q"); a.onmessage = () => hit("channel"); setTimeout(() => b.postMessage(1), 20); }, resize: () => { new ResizeObserver(() => hit("resize")).observe(document.body); },
      database: () => { const t = indexedDB.open("y"); t.onsuccess = () => hit("database"); }, image: () => { const i = new Image(); i.onerror = () => hit("image"); i.src = "/none.png"; }, key: () => { addEventListener("keydown", () => hit("key"), { once: true }); dispatchEvent(new KeyboardEvent("keydown")); }, hash: () => { hit("hash"); n--; location.hash = "there"; }, storage: () => { hit("storage"); n--; localStorage.x = "1"; }, idle: () => requestIdleCallback(() => hit("idle")) };`, { mode });
  await page.waitForFunction(() => window.test); const all = await page.evaluate(() => Object.keys(test)), late = {};
  for (let round = 0; round < 2; round++) for (const name of all) { if (round && /hash|storage|resize/.test(name)) continue; await page.waitForTimeout(1500); await page.evaluate((n) => { test[n](); }, name); await page.waitForTimeout(400); (late[name] ??= []).push(await page.evaluate((n) => log[n] ?? "NEVER", name)); }
  console.log("ms until the page shows it, after 1.5 quiet seconds:", JSON.stringify(late)); check("all sources are seen", !JSON.stringify(late).includes("NEVER") && Object.values(late).flat().every((x) => x <= 130)); eq("no errors", page.errors, []); await page.close();
}
{ // wrong calls say so in development
  const cases = { "a function as text": ["html`<p>${() => 1}</p>`", "a function: call it"], "an object as text": ["html`<p>${{ a: 1 }}</p>`", "an object"], "an object as attribute": ["html`<p title=${{ a: 1 }}></p>`", "an object"], "a called handler": ["html`<p @click=${Promise.resolve(1)}></p>`", "takes a function"], "a value as tag": ["html`<${'p'}>x</p>`", "name of a tag"], "a value as attribute name": ["html`<p ${'a'}=1></p>`", "cannot stand here"], "inside a textarea": ["html`<textarea>${'x'}</textarea>`", "cannot stand inside"], "bind to a wrong name": ["html`<input value=${bind({ a: 1 }, 'b')}>`", "there is no"], "a view that sorts what is kept": ["(window.d ??= (() => { const d = { l: [3, 1] }; keep(d, 'sorts'); return d; })(), html`<p>${d.l.sort()}</p>`)", "toSorted"], "a memo that forgets": ["html`<p>${memo([1], () => html`${window.k = (window.k ?? 0) + 1}`)}</p>`", "no value in its list"] };
  for (const [name, [code, wanted]] of Object.entries(cases)) { const page = await lab.page(`import { html, show, bind, memo, keep } from "plain"; show("#app", () => ${code});`, { mode }); await page.waitForTimeout(100); check("says so: " + name, page.errors.length === 1 && page.errors[0].includes(wanted), JSON.stringify(page.errors) + (await html(page))); await page.close(); }
  const page = await lab.page(`import { html, show } from "plain"; window.bad = false; let n = 0; setInterval(() => n++, 50); show("#app", () => html\`\${bad ? null.x : n}\`);`); await page.evaluate(() => (bad = true)); await page.waitForTimeout(300); eq("a broken view tells it once", page.errors.length, 1); await page.evaluate(() => (bad = false)); await page.waitForTimeout(200); const a = await html(page); await page.waitForTimeout(200); check("and goes on when it works again", a !== (await html(page))); await page.close();
}
{ // the same without moveBefore(), as in Safari, and typing Japanese while the page looks again and again
  const page = await lab.page(`delete Element.prototype.moveBefore; const { html, show, bind, draw } = await import("plain"); const s = window.s = { rows: [1, 2, 3, 4].map((id) => ({ id, t: "row " + id })), n: 0 }; window.draw = draw; setInterval(() => s.n++, 20); show("#app", () => html\`<p>\${s.n}</p><ul>\${s.rows.map((r) => html\`<li key=\${r.id}><input value=\${bind(r, "t")}></li>\`)}</ul>\`);`, { mode });
  for (const move of ["reverse()", "unshift(s.rows.pop())", "push(s.rows.shift())"]) for (let at = 0; at < 4; at++) eq("without moveBefore: focus on " + at + " after " + move, await page.evaluate(([move, at]) => { const el = document.querySelectorAll("li input")[at]; el.focus(); el.setSelectionRange(1, 2); const id = s.rows[at].id; new Function("s", "s.rows." + move)(s); draw(); return [document.activeElement === el, el.value === "row " + id, el.selectionStart, [...document.querySelectorAll("li input")].map((e) => e.value).join() === s.rows.map((r) => r.t).join()]; }, [move, at]), [true, true, 1, true]);
  const c = await page.context().newCDPSession(page); await page.locator("li input").first().focus(); await page.keyboard.press("End"); await c.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 }); await page.waitForTimeout(200); await c.send("Input.imeSetComposition", { text: "にほ", selectionStart: 2, selectionEnd: 2 }); await page.waitForTimeout(200); await c.send("Input.insertText", { text: "日本" }); await page.waitForTimeout(100);
  check("Japanese typing", /^row \d日本$/.test(await page.evaluate(() => s.rows[0].t)) && (await page.locator("li input").first().inputValue()) === (await page.evaluate(() => s.rows[0].t)), await page.evaluate(() => s.rows[0].t)); eq("no errors", page.errors, []); await page.close();
}
{ // numbers while typing, with a handler that only takes whole numbers
  const page = await lab.page(`import { html, show, bind } from "plain"; const s = window.s = { q: 5, p: 1.5 }; show("#app", () => html\`<input id=q type=number value=\${s.q} @input=\${(e) => s.q = Math.max(0, Math.floor(e.target.value))}><input id=p type=number step=any value=\${bind(s, "p")}>\`);`, { mode });
  await page.click("#q"); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.press("Backspace"); await page.waitForTimeout(150); eq("an empty number stays empty while typing", await page.$eval("#q", (e) => e.value), ""); await page.keyboard.type("12", { delay: 60 }); eq("typed", await page.evaluate(() => [s.q, document.querySelector("#q").value]), [12, "12"]);
  await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.press("Backspace"); await page.keyboard.press("Tab"); await page.waitForTimeout(150); eq("and shows 0 when the field is left", await page.$eval("#q", (e) => e.value), "0");
  await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("2.05", { delay: 60 }); eq("a number with a point", await page.evaluate(() => [s.p, document.querySelector("#p").value]), [2.05, "2.05"]); eq("no errors", page.errors, []); await page.close();
}
{ // components: 3 custom elements with their own view and state, one leaves and comes back, one is forgotten
  const page = await lab.page(`import { html, show, bind } from "plain"; const s = window.s = { names: ["a", "b", "c"], on: true };
    class Hello extends HTMLElement { n = 0; connectedCallback() { show(this, () => html\`<button @click=\${() => this.n++}>\${this.name} \${this.n}</button>\`); } } customElements.define("x-hello", Hello);
    show("#app", () => s.on && s.names.map((name) => html\`<x-hello key=\${name} .name=\${name}></x-hello>\`)); window.kept = document.querySelector("x-hello"); window.runs = 0; window.weak = new WeakRef(document.querySelectorAll("x-hello")[1]);`, { mode });
  await page.click("x-hello button"); eq("component with its own state", await page.$$eval("x-hello", (a) => a.map((e) => e.textContent)), ["a 1", "b 0", "c 0"]);
  await page.evaluate(() => { s.on = false; }); await page.waitForTimeout(150); await page.evaluate(() => { kept.n = 7; document.querySelector("#app").after(kept); }); await page.waitForTimeout(150); eq("comes back with the new value", await page.evaluate(() => kept.textContent), "a 7");
  const c = await page.context().newCDPSession(page); await page.waitForTimeout(100); for (let i = 0; i < 3; i++) await c.send("HeapProfiler.collectGarbage"); await page.waitForTimeout(50); eq("a forgotten component is freed", await page.evaluate(() => weak.deref() === undefined), true); eq("no errors", page.errors, []); await page.close();
}
{ // two tabs, the same field, storage that is full or damaged
  const app = `import { html, show, bind, keep } from "plain"; const s = window.s = { items: [{ id: "a", name: "Tent" }], note: "" }; window.saved = keep(s, "two", { undo: true, like: { items: [{ id: "", name: "" }] } }); show("#app", () => html\`\${s.items.map((i) => html\`<input key=\${i.id} value=\${bind(i, "name")}>\`)}<textarea value=\${bind(s, "note")}></textarea>\`);`;
  const context = await lab.browser.newContext(), one = await lab.page(app, { mode, context }), two = await lab.page(app, { mode, context }), first = one.locator("input").first();
  await first.focus(); await first.evaluate((e) => e.setSelectionRange(2, 2)); await one.keyboard.type("XY"); await one.waitForTimeout(150); eq("the other tab shows it while it is typed", await two.locator("input").first().inputValue(), "TeXYnt");
  await two.evaluate(() => { s.items.unshift({ id: "b", name: "Soap" }); s.note = "hi"; }); await one.waitForTimeout(250); await one.keyboard.type("Z"); await one.waitForTimeout(150); eq("typing goes on", await one.evaluate(() => [s.items.map((i) => i.name), document.activeElement.value, document.activeElement.selectionStart, s.note]), [["Soap", "TeXYZnt"], "TeXYZnt", 5, "hi"]);
  await one.keyboard.press("Tab"); await one.evaluate(() => saved.undo()); await one.waitForTimeout(150); eq("undo takes back only my typing", await two.evaluate(() => [s.items.map((i) => i.name), s.note]), [["Soap", "Tent"], "hi"]);
  await one.evaluate(() => saved.redo()); eq("redo", await one.evaluate(() => s.items[1].name), "TeXYZnt");
  await one.close(); await two.close();
  const old = await context.newPage(); await old.goto(lab.url); await old.evaluate(() => { localStorage.two = JSON.stringify({ items: [{ id: "a", name: "ok" }, { id: 5 }, { id: "c", name: "fine", extra: 1 }], note: 3, later: "?" }); }); await old.close();
  const three = await lab.page(app, { mode, context }); eq("a half damaged save: what is right stays", await three.evaluate(() => [s, !!localStorage["two (damaged)"]]), [{ items: [{ id: "a", name: "ok" }, { id: "c", name: "fine", extra: 1 }], note: "", later: "?" }, true]);
  await three.evaluate(() => { s.when = new Date(); }); await three.waitForTimeout(150); check("a Date says so", three.errors.some((e) => e.includes("not Date")), JSON.stringify(three.errors)); await context.close();
}
console.log(`${good} right, ${bad} not right`); await lab.close();
