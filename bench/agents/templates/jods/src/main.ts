import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const page = store({ title: "Hello" });

class MyApp extends JodsElement {
  render() {
    return html`<h1>${page.title}</h1>`;
  }
}
MyApp.define("my-app");

document.querySelector("#app")!.append(document.createElement("my-app"));
