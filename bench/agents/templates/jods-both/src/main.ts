import { store } from "jods";
import { html } from "jods/html";
import { define } from "../lib/define";

const page = store({ title: "Hello" });

define("my-app", () => html`<h1>${page.title}</h1>`);

document.querySelector("#app")!.append(document.createElement("my-app"));
