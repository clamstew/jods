// @vitest-environment node
import { parseHTML } from "linkedom";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { store } from "../../index";

// Many projects, and most coding agents, test components on linkedom. It lacks
// some DOM features, so this checks that the basics keep working there. Setting
// these three globals is enough.
const names = ["document", "HTMLElement", "customElements"];
const g = globalThis as any;
const before: Record<string, unknown> = {};
beforeAll(() => {
  const { window } = parseHTML("<!doctype html><html><body></body></html>");
  for (const name of names) {
    before[name] = g[name];
    g[name] = (window as any)[name];
  }
});
afterAll(() => Object.assign(g, before));

it("jods/html and jods/element render and update on linkedom", async () => {
  const { html } = await import("../../html");
  const { JodsElement } = await import("../../element");
  const warn = vi.spyOn(console, "warn");
  const s = store({ title: "one", rows: [{ id: 1 }, { id: 2 }] });
  class List extends JodsElement {
    static props = { count: 0 };
    render() {
      return html`<h1 class=${s.title}>${s.title}</h1>
        <ul>${s.rows.map((r) => html`<li key=${r.id}><b>${r.id}</b></li>`)}</ul>`;
    }
  }
  List.define("x-linkedom-list");
  const el = document.createElement("x-linkedom-list");
  document.body.append(el);
  const rows = () => Array.from(el.querySelectorAll("li"));
  expect(el.querySelector("h1")!.textContent).toBe("one");
  expect(rows().map((li) => li.textContent)).toEqual(["1", "2"]);

  const first = rows()[0];
  s.title = "two";
  s.rows.unshift({ id: 3 });
  await Promise.resolve();
  expect(el.querySelector("h1")!.className).toBe("two");
  expect(rows().map((li) => li.textContent)).toEqual(["3", "1", "2"]);
  expect(rows()[1]).toBe(first);
  expect(warn).not.toHaveBeenCalled();
});

it("jods/h appends nodes and text on linkedom", async () => {
  const { h } = await import("../../h");
  const el = h("p", null, "a", h("b", null, 1), [" ", document.createTextNode("c")]);
  expect(el.innerHTML).toBe("a<b>1</b> c");
});
