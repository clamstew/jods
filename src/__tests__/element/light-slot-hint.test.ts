/**
 * Dev hint when a Light DOM element uses <slot> or slotted content
 * that will not project (issue #613).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { flush } from "../../index";

const later = () => new Promise<void>((done) => setTimeout(done, 20));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function hints(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).filter((t) => t.includes("slots do not project"));
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("Light DOM slots that do not project", () => {
  it("warns once when a Light DOM element renders <slot>", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class LightCard extends JodsElement {
      render() {
        return html`<div class="card"><slot></slot></div>`;
      }
    }
    const tag = uniqueName("light-card");
    LightCard.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = "<p>Body</p>";
    document.body.append(el);
    flush();
    const said = hints(warn);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("<" + tag + ">");
    expect(said[0]).toContain("static shadow = true");
    expect(said[0]).toContain("this.kids = [...this.childNodes]");
    expect(said[0]).toContain("${this.kids}");
    expect(said[0]).not.toMatch(/[\u2013\u2014]/);

    const again = document.createElement(tag);
    document.body.append(again);
    flush();
    expect(hints(warn)).toHaveLength(1);
  });

  it("warns when Light DOM children use a slot attribute", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class LightNamed extends JodsElement {
      render() {
        return html`<div class="card"></div>`;
      }
    }
    const tag = uniqueName("light-named");
    LightNamed.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = '<p slot="body">Body</p>';
    document.body.append(el);
    flush();
    const said = hints(warn);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("<" + tag + ">");
  });

  it("stays quiet for Shadow DOM slots", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class ShadowCard extends JodsElement {
      static shadow = true;
      render() {
        return html`<div class="card"><slot></slot></div>`;
      }
    }
    const tag = uniqueName("shadow-card");
    ShadowCard.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = "<p>Body</p>";
    document.body.append(el);
    flush();
    await later();
    expect(el.shadowRoot?.querySelector("slot")).toBeTruthy();
    expect(hints(warn)).toEqual([]);
  });

  it("stays quiet for Light DOM without slots", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class PlainCard extends JodsElement {
      kids: Node[] = [];
      build() {
        this.kids = Array.from(this.childNodes);
      }
      render() {
        return html`<div class="card">${this.kids}</div>`;
      }
    }
    const tag = uniqueName("plain-card");
    PlainCard.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = "<p>Body</p>";
    document.body.append(el);
    flush();
    await later();
    expect(el.textContent).toContain("Body");
    expect(hints(warn)).toEqual([]);
  });

  it("is absent in the production build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;
    expect(readFileSync(distElement, "utf8")).not.toMatch(/slots do not project/);
    expect(readFileSync(resolve(__dirname, "../../../dist/element.cjs"), "utf8")).not.toMatch(
      /slots do not project/
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: BuiltElement } = await import(pathToFileURL(distElement).href);
    const { html: builtHtml } = await import(
      pathToFileURL(resolve(__dirname, "../../../dist/html.js")).href
    );
    class ProdCard extends BuiltElement {
      render() {
        return builtHtml`<div><slot></slot></div>`;
      }
    }
    const tag = uniqueName("prod-card");
    ProdCard.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = "<p>Body</p>";
    document.body.append(el);
    flush();
    await later();
    expect(hints(warn)).toEqual([]);
  });
});
