import { html, render } from "jods-src/html/runtime"; import * as L from "lit-html"; import { repeat } from "lit-html/directives/repeat.js";
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: i, a: "name " + i, b: i * 2, on: i % 2 === 0 }));
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
window.perf = (n) => {
  const libs = { jods: [(rs) => html`<table><tbody>${rs.map((r) => html`<tr key=${r.id} class=${r.on ? "on" : ""}><td>${r.a}</td><td><a href="/x/${r.id}" @click=${() => r}>${r.b}</a></td><td><input type=checkbox .checked=${r.on}></td></tr>`)}</tbody></table>`, (c, t) => render(c, t)],
    lit: [(rs) => L.html`<table><tbody>${repeat(rs, (r) => r.id, (r) => L.html`<tr class=${r.on ? "on" : ""}><td>${r.a}</td><td><a href="/x/${r.id}" @click=${() => r}>${r.b}</a></td><td><input type=checkbox .checked=${r.on}></td></tr>`)}</tbody></table>`, (c, t) => L.render(t, c)] };
  const out = {};
  for (const k of ["jods", "lit", "jods", "lit"]) { const [T, R] = libs[k], res = (out[k] = {}); const time = (nm, f) => { const t = performance.now(); f(); (res[nm] ||= []).push(performance.now() - t); };
    for (let z = 0; z < 5; z++) { const c = document.createElement("div"); document.body.append(c); let rs = mk(n); time("create", () => R(c, T(rs))); time("same again", () => R(c, T(rs))); rs[5].a = "x"; time("one text", () => R(c, T(rs))); for (let i = 0; i < n; i += 10) rs[i].a += "!"; time("each 10th", () => R(c, T(rs))); [rs[1], rs[n - 2]] = [rs[n - 2], rs[1]]; time("swap 2", () => R(c, T(rs))); rs = rs.filter((_, i) => i !== 3); time("remove 1", () => R(c, T(rs))); rs.unshift({ id: -1, a: "new", b: 1 }); time("add first", () => R(c, T(rs))); rs.reverse(); time("reverse", () => R(c, T(rs))); const s = rs.map((r) => [Math.sin(r.id * 99), r]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); time("shuffle", () => R(c, T(s))); time("replace all", () => R(c, T(mk(n).map((r) => ({ ...r, id: "n" + r.id }))))); time("clear", () => R(c, T([]))); c.remove(); }
    for (const q in res) res[q] = +med(res[q]).toFixed(1); }
  return out;
};
