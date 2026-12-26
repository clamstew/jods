import { component, html, draw } from "./short";
let count = 0, seconds = 0;
const form = { name: "", big: false };
component("x-app", () => html`<button @click=${() => count++}>${count}</button><input ::value=${[form, "name"]} /><input type="checkbox" ::checked=${[form, "big"]} /><p>${form.big ? form.name.toUpperCase() : form.name} ${seconds}</p><a @click=${async () => { await 0; seconds = 5; }}></a><b @click=${() => { setTimeout(() => (seconds = 9)); }}></b>`);
document.querySelector("#app")!.append(document.createElement("x-app"));
