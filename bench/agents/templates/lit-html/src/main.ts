import { html, render } from "lit-html";

const page = { title: "Hello" };

const app = () => html`<h1>${page.title}</h1>`;

function update() {
  render(app(), document.querySelector<HTMLElement>("#app")!);
}

update();
