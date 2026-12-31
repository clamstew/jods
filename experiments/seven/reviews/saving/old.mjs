// The same three cases with 6.2.3
import { createRequire } from "node:module";
const root = "/tmp/claude-0/s/136392346579/scratchpad/seven/";
const { JSDOM } = createRequire(root + "r3/package.json")("jsdom");
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" });
for (const k of ["window", "document", "localStorage", "sessionStorage", "HTMLElement", "customElements", "StorageEvent", "Event", "Node", "Element", "CustomEvent", "MutationObserver", "DocumentFragment", "Text", "Comment", "NodeFilter"]) globalThis[k] ??= dom.window[k];
globalThis.addEventListener = (...a) => dom.window.addEventListener(...a); globalThis.removeEventListener = (...a) => dom.window.removeEventListener(...a);
const p = root + "n623/package/dist/";
const { store, json, onUpdate } = await import(p + "index.js");
const { history } = await import(p + "history.js");
const { persist } = await import(p + "persist-local.js").catch(async () => await import(p + "persist/local.js"));
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const show = () => Object.entries(localStorage).map(([k, v]) => k + " " + String(v).slice(0, 100));
{
  const s = store({ text: "" }); const stop = persist(s, "note"); await tick(); s.text = "saved yesterday"; await tick(400); (stop.stop || stop)?.(); console.log("1 saved", show());
  const app = store({ open: false }); let s2, h;
  onUpdate(app, () => { if (app.open && !s2) { s2 = store({ text: "" }); h = history(s2); persist(s2, "note"); } });
  app.open = true; await tick(400);
  console.log("1 text", s2.text, "canUndo", h.canUndo); h.undo(); await tick(400); console.log("1 after undo", s2.text, show());
}
localStorage.clear();
{
  const s = store({ user: "Ann", secret: "x" }); persist(s, "app"); await tick(); s.secret = "y"; await tick(400);
  s.user = null; localStorage.clear(); await tick(400); console.log("3 after sign out", show());
}
localStorage.clear();
{
  localStorage.app = JSON.stringify({ theme: "dark" });
  const s = store({ theme: "light", recent: [] }); persist(s, "app"); await tick(400); console.log("2 new tab", json(s));
  const text = JSON.stringify({ theme: "blue" }); localStorage.app = text;
  const e = new dom.window.StorageEvent("storage", { key: "app", newValue: text, storageArea: localStorage });
  dom.window.dispatchEvent(e); await tick(400); console.log("2 after the old tab wrote", json(s));
}
