import { both, end } from "./br.mjs";
const opts = { args: ["--js-flags=--expose-gc"] };
const leak = async ({ store, computed, html, render, JodsElement, history, tick }) => {
  const free = async () => { for (let i = 0; i < 6; i++) { gc(); await new Promise(r => setTimeout(r, 15)); } };
  const alive = (refs) => refs.filter(r => r.deref()).length;
  const out = {};
  const g = window.g = store({ items: Array.from({ length: 200 }, (_, id) => ({ id, text: "t" + id, sel: false })), q: "", other: 0, open: true });
  class Plain extends JodsElement { static props = { item: null }; render({ item }) { return html`<b @click=${() => item.sel = true}>${item.text}</b>${g.q}`; } }
  Plain.define("l-plain");
  class Own extends JodsElement { static props = { item: null };
    state = store({ open: false, big: new Array(1000).fill(1), mine: computed(() => this.state.open + this.item.text) });
    render({ item, state }) { return html`<b>${state.mine}</b>${item.sel}`; } }
  Own.define("l-own");
  class Sig extends JodsElement { static props = { item: null };
    onconnect() { window.addEventListener("resize", () => this.update(), { signal: this.signal }); fetch("data:,x", { signal: this.signal }); }
    render({ item }) { return html`<b>${item.text}</b>`; } }
  Sig.define("l-sig");
  for (const [name, tpl] of [["plain", (x) => html`<li key=${x.id}><l-plain .item=${x}></l-plain></li>`], ["own", (x) => html`<li key=${x.id}><l-own .item=${x}></l-own></li>`], ["sig", (x) => html`<li key=${x.id}><l-sig .item=${x}></l-sig></li>`]]) {
    const root = document.createElement("div"); document.body.append(root);
    render(root, html`<ul>${g.items.map(tpl)}</ul>`);
    let refs = [...root.querySelectorAll("li > *")].map(e => new WeakRef(e));
    const n = refs.length;
    render(root, html`<ul>${[]}</ul>`);
    await tick(); await free();
    out[name + " after the rows are gone"] = `${alive(refs)}/${n}`;
    g.items.forEach(x => x.text += "!"); await tick(); await free();
    out[name + " and after a write"] = `${alive(refs)}/${n}`;
    root.remove();
  }
  return out;
};
await both("leak", leak, opts);
await both("leak: an element taken out by the app", async ({ store, computed, html, JodsElement, tick }) => {
  const free = async () => { for (let i = 0; i < 6; i++) { gc(); await new Promise(r => setTimeout(r, 15)); } };
  const g = window.g = store({ user: { name: "A" }, n: 0 });
  class P extends JodsElement { state = store({ q: "", found: computed(() => this.state.q + g.user.name + this.localName) }); render({ state }) { return html`<p>${state.found} ${g.user.name} ${g.n}</p><input @input=${e => state.q = e.target.value}>`; } }
  P.define("l-page");
  const make = () => { const el = document.createElement("l-page"); document.body.append(el); const r = new WeakRef(el); return r; };
  const r = make(); await tick(); r.deref().remove();
  await tick(); await free();
  const a = !!r.deref();
  g.user.name = "B"; g.n++; await tick(); await free();
  const b = !!r.deref();
  // somebody else reads the same now
  const r2 = make(); await tick(); await free();
  return { stillThere: a, afterWrite: b, afterAnotherReads: !!r.deref() };
}, opts);
end();
