// The other answer to "when is it drawn again?": no look now and then, but wrapped setTimeout, promises, fetch and addEventListener, as zone.js does. What does it miss?
import { cpSync, readFileSync, writeFileSync, mkdirSync } from "node:fs"; import { start } from "./lab.mjs";
const lib = "/tmp/yard-plain-still"; mkdirSync(lib, { recursive: true }); cpSync(new URL("../lib", import.meta.url).pathname, lib, { recursive: true });
const text = readFileSync(lib + "/draw.ts", "utf8"); if (!text.includes("timer = setTimeout(look, ms);")) throw new Error("the line has changed"); writeFileSync(lib + "/draw.ts", text.replace("timer = setTimeout(look, ms);", "void ms;"));
const patch = `import { draw } from "${lib}/index.ts"; const later = () => old.queueMicrotask(draw), old = { queueMicrotask: queueMicrotask.bind(window) }; const wrap = (fn) => typeof fn !== "function" ? fn : function (...a) { try { return fn.apply(this, a); } finally { later(); } };
  if (PATCH) { for (const n of ["setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask"]) { const f = window[n]; window[n] = (fn, ...a) => f.call(window, wrap(fn), ...a); }
  const add = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (t, fn, o) { return add.call(this, t, wrap(fn), o); }; const then = Promise.prototype.then; Promise.prototype.then = function (a, b) { return then.call(this, wrap(a), wrap(b)); };
  const f = window.fetch; window.fetch = (...a) => { const p = f(...a); then.call(p, later, later); return p; }; const json = Response.prototype.json; Response.prototype.json = function () { const p = json.call(this); then.call(p, () => then.call(Promise.resolve(), later)); return p; }; }`;
const app = `import { html, show } from "${lib}/index.ts"; let n = 0; window.shown = () => document.querySelector("p").textContent === text(); const text = () => n + " " + location.hash + " " + localStorage.x + " " + (Date.now() > until); let until = Infinity; show("#app", () => html\`<p>\${text()}</p>\`);
  window.test = { "setTimeout": () => setTimeout(() => n++, 20), "after an await": async () => { await new Promise((d) => setTimeout(d, 20)); await null; await null; n++; }, "fetch and json()": async () => { const r = await fetch("/slow?ms=30"); await r.json(); n++; }, "fetch, 3 steps later": async () => { const r = await fetch("/slow?ms=30"); await r.json(); await null; await null; await null; n++; }, "worker.onmessage": () => { new Worker(URL.createObjectURL(new Blob(["postMessage(1)"]))).onmessage = () => n++; }, "channel.onmessage": () => { new BroadcastChannel("q").onmessage = () => n++; const b = new BroadcastChannel("q"); setTimeout(() => b.postMessage(1), 5); }, "ResizeObserver": () => new ResizeObserver(() => n++).observe(document.body), "indexedDB onsuccess": () => { indexedDB.open("y").onsuccess = () => n++; }, "image.onerror": () => { const i = new Image(); i.onerror = () => n++; i.src = "/none.png"; }, "key listener": () => { addEventListener("keydown", () => n++); dispatchEvent(new KeyboardEvent("keydown")); }, "location.hash": () => { location.hash = "there"; }, "localStorage": () => { localStorage.x = "1"; }, "crypto digest": async () => { await crypto.subtle.digest("SHA-256", new Uint8Array(9)); n++; }, "the time": () => { until = Date.now() + 30; } };`;
const lab = await start();
for (const [name, on] of [["only after events of a template", false], ["with wrapped globals", true]]) {
  const missed = []; let names = [""];
  for (let i = 0; i < names.length; i++) {
    const page = await lab.page(patch.replace("PATCH", String(on)) + app); names = await page.evaluate(() => Object.keys(test));
    await page.evaluate((name) => { test[name](); }, names[i]); await page.waitForTimeout(300);
    if (!(await page.evaluate(() => shown()))) missed.push(names[i]); await page.close();
  }
  console.log(`${name}: the page stays old after ${missed.length} of ${names.length}:`, missed.join(", "));
}
await lab.close();
