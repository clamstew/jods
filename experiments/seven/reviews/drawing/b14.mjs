import { both, end } from "./br.mjs";
await both("errors in the hooks", async ({ store, html, JodsElement, tick }) => {
  const s = store({ n: 1, bad: true });
  const out = {};
  const make = async (name, C) => {
    C.define(name); const el = document.createElement(name); 
    try { document.body.append(el); } catch (e) { out[name + " append threw"] = e.message; }
    await tick(); const a = el.textContent; s.n++; await tick(); const b = el.textContent;
    s.bad = false; await tick(); const c = el.textContent; s.n++; await tick(); const d = el.textContent;
    el.remove(); await tick(); document.body.append(el); await tick(); const e = el.textContent; s.n++; await tick(); const f = el.textContent;
    el.remove(); s.bad = true; await tick();
    out[name] = [a, b, "ok", c, d, "again", e, f].join(" ");
  };
  await make("e-connect", class extends JodsElement { onconnect() { if (s.bad) throw Error("onconnect"); } render() { return html`n${s.n}`; } });
  await make("e-build", class extends JodsElement { build() { if (s.bad) throw Error("build"); } render() { return html`n${s.n}`; } });
  await make("e-render", class extends JodsElement { render() { const n = s.n; if (s.bad) throw Error("render"); return html`n${n}`; } });
  await make("e-onrender", class extends JodsElement { render() { return html`n${s.n}`; } onrender() { if (s.bad) throw Error("onrender"); } });
  await make("e-dis", class extends JodsElement { render() { return html`n${s.n}`; } ondisconnect() { throw Error("ondisconnect"); } });
  await make("e-template", class extends JodsElement { render() { return html`<p>${s.n}</p><input .valueAsNumber=${s.bad ? "x" : 1} .selectionStart=${s.bad ? 5 : null}><b>${s.n}</b>`; } });
  return out;
});
await both("remove, add again, move: how often is it drawn", async ({ store, html, JodsElement, tick, onUpdate }) => {
  const s = store({ n: 1 });
  const log = [];
  class A extends JodsElement { build() { log.push("build"); } onconnect() { log.push("on"); s.subscribe?.(() => log.push("sub"), { signal: this.signal }); } ondisconnect() { log.push("off"); } render() { log.push("r" + s.n); return html`<p>${s.n}</p>`; } onrender() { log.push("or"); } }
  A.define("a-a");
  const el = document.createElement("a-a"), box = document.createElement("div"); document.body.append(el, box);
  await tick(); log.push("| move");
  box.append(el); await tick(); log.push("| write"); s.n++; await tick();
  log.push("| off"); el.remove(); await tick(); log.push("| write"); s.n++; await tick();
  log.push("| on"); box.append(el); await tick(); log.push("| write"); s.n++; await tick();
  log.push("| write, off, on in one go"); s.n++; el.remove(); box.append(el); await tick();
  log.push("| off, write, on in one go"); el.remove(); s.n++; box.append(el); await tick();
  log.push("| update twice"); el.update(); el.update(); await tick();
  return [log.join(" "), el.innerHTML];
});
end();
