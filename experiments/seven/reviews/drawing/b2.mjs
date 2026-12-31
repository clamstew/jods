import { both, end } from "./br.mjs";
await both("moved row: component disconnects?", async ({ store, html, JodsElement, tick }) => {
  const log = [];
  class R extends JodsElement { static props = { n: "" };
    onconnect() { log.push("+" + this.n); } ondisconnect() { log.push("-" + this.n); }
    render({ n }) { return html`<i>${n}</i>`; } }
  R.define("x-row");
  const s = store({ list: ["a", "b", "c", "d"] });
  class L extends JodsElement { render() { return html`<ul>${s.list.map(k => html`<li key=${k}><x-row .n=${k}></x-row></li>`)}</ul>`; } }
  L.define("x-list");
  document.body.append(document.createElement("x-list"));
  log.push("|");
  s.list.unshift(s.list.pop());
  await tick();
  return [log.join(" "), document.body.textContent];
});
await both("xlink:href", async ({ html, render }) => {
  const root = document.createElement("div"); document.body.append(root);
  render(root, html`<svg width="100" height="100"><defs><rect id="r" width="50" height="40"></rect></defs><use id="u" xlink:href=${"#r"}></use><use id="v" xlink:href="#r"></use><use id="w" href=${"#r"}></use></svg>`);
  return ["u", "v", "w"].map(i => { const b = root.querySelector("#" + i).getBBox(); return i + ":" + b.width + "x" + b.height; });
});
await both("progress NaN then recover", async ({ store, html, JodsElement, tick }) => {
  const s = store({ done: 1, total: 2, name: "a" });
  class P extends JodsElement { render() { return html`<div>${html`<progress .value=${s.done / s.total}></progress>`}</div><p title=${s.name}>${s.name}</p>`; } }
  P.define("x-p");
  const el = document.createElement("x-p"); document.body.append(el);
  const out = [el.innerHTML];
  s.done = 0; s.total = 0; s.name = "b"; await tick();
  out.push(el.innerHTML);
  s.total = 10; await tick();
  out.push(el.innerHTML);
  return out;
});
await both("select value= with options later", async ({ store, html, JodsElement, tick }) => {
  const s = store({ city: "paris", cities: [] });
  class P extends JodsElement { render() { return html`<select value=${s.city}>${s.cities.map(c => html`<option value=${c}>${c}</option>`)}</select>`; } }
  P.define("x-p");
  const el = document.createElement("x-p"); document.body.append(el);
  s.cities = ["london", "paris"]; await tick();
  return el.querySelector("select").value;
});
await both("select .value= with options later", async ({ store, html, JodsElement, tick }) => {
  const s = store({ city: "paris", cities: [] });
  class P extends JodsElement { render() { return html`<select .value=${s.city}>${s.cities.map(c => html`<option value=${c}>${c}</option>`)}</select>`; } }
  P.define("x-p");
  const el = document.createElement("x-p"); document.body.append(el);
  s.cities = ["london", "paris"]; await tick();
  return el.querySelector("select").value;
});
await both(".value null-prototype object", async ({ html, render, JodsElement, tick }) => {
  class C extends JodsElement { static props = { value: null }; render({ value }) { return html`${value && Object.keys(value).join()}`; } }
  C.define("x-chart");
  const root = document.createElement("div"); document.body.append(root);
  const view = (o, n) => html`<x-chart .value=${o}></x-chart><p>${n}</p>`;
  const group = (l) => Object.groupBy(l, x => x);
  render(root, view(group(["a", "b"]), 1)); await tick();
  const out = [root.textContent];
  try { render(root, view(group(["c"]), 2)); } catch (e) { out.push(String(e)); }
  await tick();
  out.push(root.textContent);
  return out;
});
await both("viewbox small letters", async ({ html, render }) => {
  const root = document.createElement("div"); document.body.append(root);
  render(root, html`<svg viewbox=${"0 0 10 10"}></svg><svg viewbox="0 0 10 10"></svg><svg viewBox=${"0 0 10 10"}></svg>`);
  return [...root.querySelectorAll("svg")].map(s => s.outerHTML + s.viewBox.baseVal?.width);
});
await both(".value undefined/null", async ({ html, render }) => {
  const root = document.createElement("div"); document.body.append(root);
  render(root, html`<input .value=${undefined}><input .value=${null}><input value=${undefined}><input value=${null}><textarea .value=${undefined}></textarea><textarea value=${undefined}></textarea>`);
  return [...root.children].map(s => s.value);
});
end();
