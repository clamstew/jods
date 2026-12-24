// Twelve usual mistakes: what happens? "silent" is the bad answer.
import { store, computed, onUpdate, json, diff } from "jods"; import { persist } from "jods/persist/local"; import { history } from "jods/history"; import { html, render } from "jods/html"; import { JodsElement, define } from "jods/element"; import { sync } from "jods/sync";
const s = store({ count: 0, items: [{ id: 1 }] }), tries = {
  'persist("key", store)': () => persist("key", s), "persist(localStorage, store, { key })": () => persist(localStorage, s, { key: "k" }),
  "computed(fn).value": () => computed(() => 1).value, 'store.subscribe("count", fn)': () => s.subscribe("count", () => {}), "store.subscribe()": () => s.subscribe(), "onUpdate(fn, store)": () => onUpdate(() => {}, s),
  "history(store).undo()": () => history(s).undo(), "html`...`.key(1)": () => html`<b></b>`.key(1), 'define("x-a", () => html`...`)': () => define("x-a", () => html`<b></b>`),
  "render(result, root)": () => render(html`<b></b>`, document.body), "sync(store, channel)": () => sync(s, new BroadcastChannel("x")), 'store.get("count")': () => s.get("count"), "store(0)": () => store(0), "JodsElement.define(class)": () => (class extends JodsElement {}).define(),
};
window.result = (async () => { const out = {}; for (const k in tries) { try { const v = tries[k](); out[k] = "silent, gives " + (typeof v); } catch (e) { out[k] = "throws: " + e.message; } } return out; })();
