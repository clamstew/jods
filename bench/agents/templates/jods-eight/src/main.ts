import { define, html, store } from "jods/web";

const page = store({ title: "Hello" });

define("my-app", () => html`<h1>${page.title}</h1>`);

document.querySelector("#app")!.append(document.createElement("my-app"));
