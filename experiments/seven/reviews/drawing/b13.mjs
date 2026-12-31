import { both, end } from "./br.mjs";
const opts = { args: ["--js-flags=--expose-gc"] };
await both("which elements stay in memory", async ({ store, computed, html, JodsElement, tick }) => {
  const free = async () => { for (let i = 0; i < 6; i++) { gc(); await new Promise(r => setTimeout(r, 15)); } };
  const g = window.g = store({ user: { name: "A" }, n: 0 });
  const kinds = {
    "no own store": class extends JodsElement { render() { return html`<p>${g.user.name}</p>`; } },
    "own store, no computed": class extends JodsElement { state = store({ q: "" }); render({ state }) { return html`<p>${state.q}${g.user.name}</p><input @input=${e => state.q = e.target.value}>`; } },
    "own store read after": class extends JodsElement { state = store({ q: "" }); render({ state }) { return html`<p>${g.user.name}${state.q}</p>`; } },
    "computed of own data only": class extends JodsElement { state = store({ q: "a", up: computed(() => this.state.q.toUpperCase()) }); render({ state }) { return html`<p>${state.up}${g.user.name}</p>`; } },
    "computed reads the shared store": class extends JodsElement { state = store({ q: "a", found: computed(() => this.state.q + g.user.name) }); render({ state }) { return html`<p>${state.found}</p>`; } },
    "computed with no this, reads shared": class extends JodsElement { state = store({ q: "a", found: computed(() => g.user.name) }); render({ state }) { return html`<p>${state.found}</p>`; } },
    "own subscribe, stopped": class extends JodsElement { onconnect() { return g.onUpdate ? undefined : undefined; } render() { return html`<p>${g.user.name}</p>`; } },
  };
  const out = {};
  let i = 0;
  for (const [name, C] of Object.entries(kinds)) {
    C.define("m-" + ++i);
    const refs = [];
    (() => { for (let k = 0; k < 20; k++) { const el = document.createElement("m-" + i); document.body.append(el); refs.push(new WeakRef(el)); } })();
    await tick();
    (() => { for (const r of refs) r.deref().remove(); })();
    await tick(); await free();
    const one = refs.filter(r => r.deref()).length;
    g.user.name += "!"; await tick(); await free();
    const two = refs.filter(r => r.deref()).length;
    out[name] = `${one}, after a write ${two} of 20`;
  }
  return out;
}, opts);
end();
