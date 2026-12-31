import { both, end } from "./br.mjs";
await both("number field: typing 1.5 and -5", async ({ store, html, JodsElement, tick }) => {
  const s = store({ n: 0, m: "" });
  class T extends JodsElement { render() { return html`<input id="a" type="number" step="any" .value=${s.n} @input=${e => s.n = +e.target.value}><input id="b" type="number" step="any" .value=${s.m} @input=${e => s.m = e.target.value}><p>${s.n}|${s.m}</p>`; } }
  T.define("x-n"); document.body.append(document.createElement("x-n"));
  window.s = s;
});
end();
