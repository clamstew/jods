// jods/web: one import for a component. It passes on `jods`, `jods/element` and `jods/html`, and has nothing of its own.
import { afterEach, describe, expect, it } from "vitest";
import * as element from "../element";
import * as elementEntry from "../element/index";
import * as html from "../html";
import * as jods from "../index";
import * as dev from "../index.dev";
import * as web from "../web";
import * as webDev from "../web.dev";

afterEach(() => void (document.body.innerHTML = ""));

describe("jods/web", () => {
  it("has everything of the three entries, and it is the same", () => {
    expect({ ...web }).toEqual({ ...jods, ...element, ...html });
    for (const [name, value] of Object.entries({ ...jods, ...element, ...html })) expect((web as any)[name], name).toBe(value);
    const names = [jods, element, html].flatMap((entry) => Object.keys(entry));
    expect(new Set(names).size, "a name that two of them have would be missing").toBe(names.length);
  });

  it("does not bring what not every page needs", () => {
    for (const name of ["history", "persist", "sync", "diff", "batch", "h"]) expect(web).not.toHaveProperty(name);
  });

  it("in development, it has the hints of the three", () => {
    expect(Object.keys(webDev).sort()).toEqual(Object.keys(web).sort());
    for (const [name, value] of Object.entries({ ...dev, ...elementEntry, ...html })) expect((webDev as any)[name], name).toBe(value);
  });

  it("is enough for a component", () => {
    const { define, flush, html, JodsElement, store } = web;
    const counter = store({ count: 1 });
    define("web-short", { label: "" }, ({ label }) => html`${label} ${counter.count}`);
    class WebLong extends JodsElement {
      state = store({ open: false });
      render({ state }: this) {
        return html`<button @click=${() => (state.open = !state.open)}>${state.open ? "open" : "closed"}</button>`;
      }
    }
    WebLong.define("web-long");
    document.body.innerHTML = `<web-short label="Count"></web-short><web-long></web-long>`;
    counter.count++;
    document.querySelector("button")!.click();
    flush();
    expect(Array.from(document.body.children, (el) => el.textContent)).toEqual(["Count 2", "open"]);
  });
});
