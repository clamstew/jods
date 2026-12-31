import { store } from "jods";
import { define } from "jods/element";
import { html } from "jods/html";
const s = store({ rows: [{ id: 1, t: "b" }, { id: 2, t: "a" }] });
define("x-ol", () => html`<ol>${s.rows.map(r => html`<li key=${r.id}>${r.t}</li>`)}</ol>`);
globalThis.go = () => { const [r] = s.rows.splice(1, 1); s.rows.splice(0, 0, r); };
