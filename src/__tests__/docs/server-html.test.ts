import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { flush, store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html-hydrate.dev"; // what an app gets in development

// "HTML from a server" of docs/docs/guides/web-components-reference.md. The code comes from the page, so the two stay together.
const page = readFileSync("docs/docs/guides/web-components-reference.md", "utf8").split("{#static-hydrate}")[1].split("\n## ")[0];
const [navLinks, likeButton, nameField] = Array.from(page.matchAll(/```js\n([\s\S]*?)```/g), (block) => block[1].replace(/^import .*\n/gm, ""));
const sent = page.match(/```html\n([\s\S]*?)```/)![1].trim();
/** Runs a block of the page. Gives the class with this name. */
const run = (code: string, back: string, names: Record<string, unknown>) =>
  new Function(...Object.keys(names), `${code}\nreturn { ${back} };`)(...Object.values(names));

afterEach(() => {
  document.body.textContent = "";
  vi.restoreAllMocks();
});

it("changes the elements that are there", () => {
  document.body.innerHTML = '<nav-links><a href="/a">A</a><a href="/b">B</a></nav-links>';
  const links = Array.from(document.querySelectorAll("a"));
  const { site } = run(navLinks, "site", { store, JodsElement }) as { site: { page: string } };
  flush();
  site.page = "/b";
  flush();
  expect(Array.from(document.querySelectorAll("a"))).toEqual(links);
  expect(links.map((link) => link.ariaCurrent)).toEqual([null, "page"]);
});

it("keeps the button of the server, and the button works at once", () => {
  const warn = vi.spyOn(console, "warn");
  document.body.innerHTML = sent;
  const button = document.querySelector("button")!;
  button.focus();
  run(likeButton, "LikeButton", { store, html, JodsElement });
  flush();
  button.click();
  flush();
  expect(document.body.innerHTML).toBe(sent.replace("3", "4"));
  expect([document.querySelector("button"), document.activeElement]).toEqual([button, button]);
  expect(warn).not.toHaveBeenCalled();
});

it("takes what someone typed into the store first", () => {
  document.body.innerHTML = "<name-field><input></name-field>";
  const field = document.querySelector("input")!;
  field.value = "Pip";
  const { form, NameField } = run(nameField, "form, NameField", { store, html, JodsElement }) as {
    form: { name: string };
    NameField: { define: (name: string) => void };
  };
  NameField.define("name-field");
  flush();
  expect(form.name).toBe("Pip");
  expect([document.querySelector("input"), field.value]).toEqual([field, "Pip"]);
  field.value = "Dewey";
  field.dispatchEvent(new Event("input"));
  expect(form.name).toBe("Dewey");
});

let n = 0;
/** Draws `view` in an element that a server filled with `there`. Did its first element stay? */
function draw(there: string, view: () => any, shadow = false) {
  const name = `x-server-html-${n++}`;
  document.body.innerHTML = `<${name}>${shadow ? "" : there}</${name}>`;
  const el = document.body.firstElementChild as InstanceType<typeof JodsElement>;
  if (shadow) el.attachShadow({ mode: "open" }).innerHTML = there; // what the browser makes of <template shadowrootmode="open">
  const root = shadow ? el.shadowRoot! : el, first = root.firstElementChild;
  class El extends JodsElement {
    static shadow = shadow;
    render() {
      return view();
    }
  }
  El.define(name);
  flush();
  return { stays: root.firstElementChild === first, now: root.innerHTML };
}

it("says the truth in its table", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const view = () => html`<p class="live">Hello ${"Ada"} <b>!</b></p>`, right = '<p class="live">Hello Ada <b>!</b></p>';
  expect(draw(right, view)).toEqual({ stays: true, now: right });
  expect(draw(right, view, true)).toEqual({ stays: true, now: right });
  expect(draw('\n<p class="live">\n  Hello <!-- name -->Ada\n  <b>!</b>\n</p>\n', view)).toEqual({ stays: true, now: right });
  expect(draw('<p class="live">Hello Grace <b>!</b></p>', view)).toEqual({ stays: true, now: right });
  expect(draw('<p class="old">Hello Ada <b>!</b></p>', view)).toEqual({ stays: true, now: right.replace("live", "old") });
  expect(draw("<p><x-other-part><i>its own</i></x-other-part></p>", () => html`<p><x-other-part></x-other-part></p>`)).toEqual({ stays: true, now: "<p><x-other-part><i>its own</i></x-other-part></p>" });
  expect(warn).not.toHaveBeenCalled();
  expect(draw('<p class="live">Bye Ada <b>!</b></p>', view)).toEqual({ stays: false, now: right });
  expect(draw('<p class="live">Hello Ada <i>!</i></p>', view)).toEqual({ stays: false, now: right });
  expect(warn).toHaveBeenCalledTimes(2);
  expect(draw("<p>1</p>", () => document.createElement("hr"))).toEqual({ stays: false, now: "<hr>" });
});
