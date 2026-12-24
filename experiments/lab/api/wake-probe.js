import { store, html, wake } from "lib"; import { toString } from "../v/api-wake/server.js";
const tick = () => new Promise((r) => setTimeout(r, 20)), warn = console.warn; let said; console.warn = (m) => { said = m; };
const cases = {
  "table without <tbody>": () => html`<table>${[1, 2].map((n) => html`<tr key=${n}><td>${n}</td></tr>`)}</table>`,
  "table with <tbody>": () => html`<table><tbody>${[1, 2].map((n) => html`<tr key=${n}><td>${n}</td></tr>`)}</tbody></table>`,
  "a <div> in a <p>": () => html`<p>${html`<div>${"x"}</div>`}</p>`, "select with .value": () => html`<select .value=${"b"}><option>a</option><option>b</option></select>`,
  "two texts side by side": () => html`<b>${["a", "", "b"]}</b>`, "text with < and quotes": () => html`<b title="${'"<'} x">${"<i>&amp;"}</b>`, "textarea .value": () => html`<textarea .value=${"hi"}></textarea>`,
  "checkbox": () => html`<input type="checkbox" .checked=${true}>`, "empty": () => html``, "only holes": () => html`${1}${html`<b>${2}</b>`}`, "svg child template": () => html`<svg>${html`<circle r=${3}></circle>`}</svg>`,
};
window.result = (async () => {
  const out = {};
  for (const name in cases) { const root = document.createElement("div"); document.body.append(root); root.innerHTML = "<!--[-->" + toString(cases[name]()) + "<!--]-->"; const nodes = [...root.querySelectorAll("*")]; said = "";
    try { wake(root, cases[name]); } catch (e) { said = "THROWS " + e.message; } await tick();
    const kept = nodes.every((n) => root.contains(n)); out[name] = (kept ? "kept" : "drawn again") + (said ? ", " + said : "") + " | " + root.innerHTML.replace(/<!--.*?-->/g, "") + (root.querySelector("select,textarea") ? " value " + root.querySelector("select,textarea").value : ""); }
  const root = document.createElement("div"); document.body.append(root); let time = "server"; const s = store({ n: 1 }), view = () => html`<b class=${time}>${time} ${s.n}</b>`; root.innerHTML = "<!--[-->" + toString(view()) + "<!--]-->"; const b = root.querySelector("b"); time = "client"; said = ""; wake(root, view); s.n++; await tick(); out["other text on the client"] = (root.querySelector("b") === b ? "kept, " : "new, ") + b.outerHTML.replace(/<!--.*?-->/g, "") + (said ? " " + said : ", no warning");
  const typed = document.createElement("div"); document.body.append(typed); const f = () => html`<input .value=${"from state"}>`; typed.innerHTML = "<!--[-->" + toString(f()) + "<!--]-->"; typed.querySelector("input").value = "typed before the script came"; wake(typed, f); out["typed before waking up"] = typed.querySelector("input").value;
  return out;
})();
