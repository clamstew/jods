/**
 * Dev hint when a JodsElement still has 6.x `store =` or `static hydrate = true`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JodsElement } from "../../element";
import { store, flush } from "../../index";
import { html } from "../../html";

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function said(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).filter((t) => t.includes("does nothing"));
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  flush();
  vi.restoreAllMocks();
});

describe("6.x leftovers on a JodsElement", () => {
  it("warns once when store = holds a jods store that render() did not read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ n: 1 });
    class Old extends JodsElement {
      store = s;
      render() {
        return html`<b>idle</b>`;
      }
    }
    const tag = uniqueName("six-store");
    Old.define(tag);
    document.body.append(new Old(), new Old());
    flush();
    const text = said(warn);
    expect(text).toHaveLength(1);
    expect(text[0]).toContain("`store =` or `stores =` does nothing");
    expect(text[0]).toContain("follows what its render() reads");
    expect(text[0]).toContain("onconnect()");
  });

  it("warns when stores = holds a jods store that render() did not read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ n: 1 });
    class Old extends JodsElement {
      stores = [s];
      render() {
        return html`<b>idle</b>`;
      }
    }
    Old.define(uniqueName("six-stores"));
    document.body.append(new Old());
    flush();
    expect(said(warn)[0]).toContain("`store =` or `stores =` does nothing");
  });

  it("stays quiet when a working field named store holds a jods store that render() reads", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ n: 1 });
    class Now extends JodsElement {
      store = s;
      render() {
        return html`<b>${s.n}</b>`;
      }
    }
    Now.define(uniqueName("six-store-read"));
    document.body.append(new Now());
    flush();
    expect(said(warn)).toEqual([]);
  });

  it("stays quiet when a working field named store is a plain object", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class Now extends JodsElement {
      store = { n: 1 };
      render() {
        return html`<b>${this.store.n}</b>`;
      }
    }
    Now.define(uniqueName("six-store-plain"));
    document.body.append(new Now());
    flush();
    expect(said(warn)).toEqual([]);
  });

  it("warns when the class still has static hydrate = true", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class Old extends JodsElement {
      static hydrate = true;
      render() {
        return html`<b>ok</b>`;
      }
    }
    Old.define(uniqueName("six-hydrate"));
    document.body.append(new Old());
    flush();
    const text = said(warn);
    expect(text).toHaveLength(1);
    expect(text[0]).toContain("`static hydrate = true` does nothing");
    expect(text[0]).toContain("jods/html/hydrate");
  });

  it("stays quiet for a 7.0 class", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ n: 1 });
    class Now extends JodsElement {
      render() {
        return html`<b>${s.n}</b>`;
      }
    }
    Now.define(uniqueName("six-now"));
    document.body.append(new Now());
    flush();
    expect(said(warn)).toEqual([]);
  });

  it("does not warn when NODE_ENV is production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      class Old extends JodsElement {
        static hydrate = true;
        store = store({ n: 1 });
        render() {
          return html`<b>ok</b>`;
        }
      }
      Old.define(uniqueName("six-prod"));
      document.body.append(new Old());
      flush();
      expect(said(warn)).toEqual([]);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("does not warn from the production dist build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: ProdEl } = await import(pathToFileURL(distElement).href);
    class Old extends ProdEl {
      static hydrate = true;
      store = { n: 1 };
      render() {
        return html`<b>ok</b>`;
      }
    }
    const tag = uniqueName("six-dist");
    Old.define(tag);
    document.body.append(new Old() as unknown as Node);
    flush();
    expect(said(warn)).toEqual([]);
  });
});
