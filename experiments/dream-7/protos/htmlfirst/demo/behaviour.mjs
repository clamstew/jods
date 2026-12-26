// What the three apps do not cover. One line for each: ok or WRONG.
import { chromium, bundle } from "./browser.mjs"; import { writeFileSync, mkdirSync } from "node:fs";
mkdirSync("/tmp/yard-htmlfirst", { recursive: true });
const browser = await chromium.launch(); let wrong = 0;
const is = (what, got, wanted) => { const ok = JSON.stringify(got) === JSON.stringify(wanted); if (!ok) wrong++; console.log(ok ? "ok    " + what : `WRONG ${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(wanted)}`); };
async function run(body, script, { dev = true, init } = {}) {
  const f = "/tmp/yard-htmlfirst/t.ts"; writeFileSync(f, script); const page = await browser.newPage(); const log = [];
  page.on("console", (m) => log.push(m.text())); page.on("pageerror", (e) => log.push(e.message));
  await page.route("http://x/", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><body>${body}</body>` }));
  if (init) await page.addInitScript(init);
  await page.goto("http://x/"); const code = await bundle(f, dev); await page.addScriptTag({ content: code, type: "module" }).catch((e) => log.push(e.message)); await page.waitForTimeout(30); return { page, log };
}
const head = 'import { page, draw, component } from "jods"; const w = window as any; w.draw = draw;';
{ // fields
  const { page, log } = await run(`<select bind="s.pick"><template each="o of options"><option :value="o" :text="o"></option></template></select>
   <input type=radio name=r value=a bind="s.radio"><input type=radio name=r value=b bind="s.radio"><input type=number bind="s.number"><textarea bind="s.text"></textarea>
   <b class="base" :class="s.cls" :aria-pressed="s.on" :data-n="s.number" :hidden="s.off">x</b><i :text="s.html"></i>`,
   head + 'const s = w.s = { pick: "two", radio: "b", number: 3 as number | null, text: "a", cls: "c", on: true, off: false, html: "<b>no</b>" }; page({ s, options: ["one", "two"] });');
  is("select shows its value, also with options from a list", await page.locator("select").inputValue(), "two");
  await page.locator("select").selectOption("one"); await page.locator("[value=a]").check(); await page.locator("[type=number]").fill(""); await page.locator("textarea").fill("b");
  is("fields write back, an empty number is null", await page.evaluate(() => [s.pick, s.radio, s.number, s.text]), ["one", "a", null, "b"]);
  is("aria-pressed is a word, data is gone for null", await page.locator("b").first().evaluate((b) => [b.getAttribute("aria-pressed"), b.hasAttribute("data-n"), b.hidden]), ["true", false, false]);
  is("text is never HTML", await page.locator("i").innerHTML(), "&lt;b&gt;no&lt;/b&gt;"); is("no messages", log, []);
}
{ // nested lists, a component, errors that stay in their place
  const { page, log } = await run(`<template id="x-count"><button @click="more()">+</button><b :text="value.n">0</b><i :text="own">0</i></template>
   <ul><template each="g of groups"><li><h2>{g.name}</h2><ol><template each="c of g.items"><li><x-count :value="c"></x-count><em>{g.name}{c.id}</em></li></template></ol></li></template></ul><p :text="bad.name.first">old</p><p id="after" :text="groups.length">?</p>`,
   head + 'class C extends HTMLElement { value = { n: 0 }; own = 0; more() { this.value.n++; this.own++; } } component("x-count", C); const groups = w.groups = [{ id: 1, name: "A", items: [{ id: 1, n: 1 }, { id: 2, n: 2 }] }, { id: 2, name: "B", items: [{ id: 1, n: 5 }] }]; page({ groups, bad: { name: null as any } });');
  is("nested lists", await page.locator("ol em").allTextContents(), ["A1", "A2", "B1"]);
  await page.locator("x-count button").nth(1).click();
  is("a component has its own state and changes the data", [await page.locator("x-count b").allTextContents(), await page.locator("x-count i").allTextContents()], [["1", "3", "5"], ["0", "1", "0"]]);
  await page.evaluate(() => { groups.reverse(); draw(); }); await page.waitForTimeout(10);
  is("components keep their state when they move", await page.locator("x-count i").allTextContents(), ["0", "0", "1"]);
  is("one broken value does not stop the page", await page.locator("#after").textContent(), "2");
  is("and is reported with its place", log[0]?.slice(0, 90), '"bad.name.first" in <p :text="bad.name.first">: Cannot read properties of null (reading \'f');
}
{ // nested lists from a server
  const { page } = await run('<ul><template each="g of groups"><li><b>{g.name}</b><ol><template each="c of g.items"><li><i>{c.name}</i></li></template></ol><u>{g.id}</u></li></template><li><b>A</b><ol><li><i>a1</i></li><li><i>a2</i></li></ol><u>1</u></li><li><b>B</b><ol></ol><u>2</u></li></ul>',
    head + 'const n = w.nodes = [...document.querySelectorAll("b, i, u")]; const groups = w.groups = [{ id: 1, name: "A", items: [{ id: 1, name: "a1" }, { id: 2, name: "a2" }] }, { id: 2, name: "B", items: [] as any[] }]; page({ groups });');
  const now = () => page.evaluate(() => [[...document.querySelectorAll("b, i, u")].map((e) => e.textContent).join(" "), nodes.every((n) => n.isConnected)]);
  is("nested lists from a server are taken over", await now(), ["A a1 a2 1 B 2", true]);
  await page.evaluate(() => { groups[1].items.push({ id: 3, name: "b1" }); groups[0].items.reverse(); groups[0].name = "AA"; draw(); }); await page.waitForTimeout(10);
  is("and go on from there", await now(), ["AA a2 a1 1 B b1 2", true]);
}
{ // text that a person wrote is never run
  const { page, log } = await run('<p id="a">{evil()}</p><div hidden if="yes">{evil()}</div><ul><template each="i of items"><li>{i.name}</li></template><li>{evil()}</li></ul>', head + "const evil = () => (w.hacked = true); page({ evil, yes: true, items: [{ id: 1, name: '{evil()}' }] });");
  is("text with braces from people is only text", await page.evaluate(() => [window.hacked ?? false, document.body.innerText.trim().split(/\s+/)]), [false, ["{evil()}", "{evil()}", "{evil()}"]]);
}
for (const [what, init] of [["with moveBefore", undefined], ["without moveBefore", () => delete Element.prototype.moveBefore]]) {
  const { page, log } = await run('<ul><template each="i of items"><li><input bind.lazy="i.name"><button @click="up(i)">up</button></li></template></ul>',
    head + 'const items = w.items = ["a","b","c","d"].map((id) => ({ id, name: "name " + id })); const up = (i: any) => { const at = items.indexOf(i); if (at) items.splice(at - 1, 2, i, items[at - 1]!); }; page({ items, up });', { init });
  await page.locator("input").nth(2).focus(); await page.keyboard.press("Home"); await page.keyboard.type("X");
  await page.evaluate(() => { items.reverse(); draw(); }); await page.waitForTimeout(10); await page.keyboard.type("Y");
  is("typing goes on while the list is turned around, " + what, await page.evaluate(() => [document.activeElement.value, [...document.querySelectorAll("input")].map((i) => i.value)]), ["XYname c", ["name d", "XYname c", "name b", "name a"]]);
  await page.evaluate(() => { items[1].name = "from another tab"; draw(); }); await page.waitForTimeout(10);
  is("a change from elsewhere does not overwrite what is being typed", await page.evaluate(() => document.activeElement.value), "XYname c");
  await page.keyboard.press("Tab"); is("the typed text wins", await page.evaluate(() => items[1].name), "XYname c");
}
for (const [what, body, script] of [["a wrong name", '<p :text="lef()">0</p>', "const left = () => 1; page({ left, list: [] });"], ["an operator", '<p :text="a + 1">0</p>', "page({ a: 1 });"], ["a call without brackets", '<button id=b @click="go">x</button>', "const go = () => {}; page({ go }); document.getElementById('b')!.click();"], ["a wrong field of an item", '<template each="i of items"><p>{i.nmae}</p></template>', 'page({ items: [{ id: 1, name: "a" }] });'], ["two items with one id", '<template each="i of items"><p>{i.id}</p></template>', "page({ items: [{ id: 1 }, { id: 1 }] });"], ["a forgotten draw()", '<p :text="s.a">1</p>', "const s = { a: 1 }; page({ s }); setTimeout(() => s.a++, 100);"]]) {
  const { page, log } = await run(body, head + script); if (what.includes("forgotten")) await page.waitForTimeout(2300); console.log(`says  ${what}: ${log[0] ?? "NOTHING"}`);
}
console.log(wrong ? wrong + " wrong" : "all right"); await browser.close();
