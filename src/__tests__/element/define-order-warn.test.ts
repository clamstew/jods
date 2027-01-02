/**
 * Dev warning when static { this.define() } runs before static props or
 * static shadow (issue #211).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JodsElement } from "../../element";
import { flush as jodsFlush } from "../../index";

const flush = () => Promise.resolve();

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function warnText(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).join("\n");
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("JodsElement.define static field order warning", () => {
  it("warns when static { this.define() } runs before static props", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("je-late-props");
    class CounterEl extends JodsElement {
      static {
        this.define(tag);
      }
      static props = { count: 0 };
    }
    await flush();
    const text = warnText(warn);
    jodsFlush();
    expect(text).toMatch(new RegExp(tag));
    expect(text).toMatch(/static props/);
    expect(text).toMatch(/count/);
    expect(text).toMatch(/MyEl\.define/);
    expect(text).toMatch(/static \{ this\.define/);
    expect(text).toMatch(/below static props and static shadow/);
    expect(customElements.get(tag)).toBe(CounterEl);
  });

  it("warns when static { this.define() } runs before static shadow, and pre-existing elements miss the shadow root", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("je-late-shadow");
    const existing = document.createElement(tag);
    document.body.appendChild(existing);

    class ShadowEl extends JodsElement {
      static {
        this.define(tag);
      }
      static shadow = true;
    }
    await flush();

    const text = warnText(warn);
    jodsFlush();
    expect(text).toMatch(new RegExp(tag));
    expect(text).toMatch(/static shadow/);
    expect(text).toMatch(/MyEl\.define/);
    expect(text).toMatch(/below static props and static shadow/);
    expect(existing.shadowRoot).toBeNull();

    const later = document.createElement(tag) as ShadowEl;
    document.body.appendChild(later);
    jodsFlush();
    expect(later.shadowRoot).not.toBeNull();
    expect(customElements.get(tag)).toBe(ShadowEl);
  });

  it("does not warn when static { this.define() } is placed after static props and static shadow", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("je-order-ok");
    class OkEl extends JodsElement {
      static props = { count: 0 };
      static shadow = true;
      static {
        this.define(tag);
      }
    }
    await flush();
    expect(warnText(warn)).not.toMatch(/ran define\(\) before/);
    expect(customElements.get(tag)).toBe(OkEl);
    expect(OkEl.observedAttributes).toEqual(["count"]);
  });

  it("does not warn when MyEl.define(tag) is called after the class body", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("je-after-body");
    class AfterEl extends JodsElement {
      static props = { count: 0 };
      static shadow = true;
    }
    AfterEl.define(tag);
    await flush();
    expect(warnText(warn)).not.toMatch(/ran define\(\) before/);
    expect(customElements.get(tag)).toBe(AfterEl);
    expect(AfterEl.observedAttributes).toEqual(["count"]);
  });

  it("does not warn for classes without static props or static shadow", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("je-bare-define");
    class BareEl extends JodsElement {
      static {
        this.define(tag);
      }
    }
    await flush();
    expect(warnText(warn)).not.toMatch(/ran define\(\) before/);
    expect(customElements.get(tag)).toBe(BareEl);
  });

  it("does not throw when console.warn is mocked or ctor.props is inherited", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {
      throw new Error("warn mocked");
    });
    class ParentEl extends JodsElement {
      static props = { label: "" };
    }
    const parentTag = uniqueName("je-parent-props");
    ParentEl.define(parentTag);
    const childTag = uniqueName("je-inherited-props");
    class ChildEl extends ParentEl {
      static {
        this.define(childTag);
      }
    }
    jodsFlush();
    await expect(flush()).resolves.toBeUndefined();
    expect(customElements.get(childTag)).toBe(ChildEl);
  });

  it("does not warn when NODE_ENV is production", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const tag = uniqueName("je-prod-env");
      class ProdEl extends JodsElement {
        static {
          this.define(tag);
        }
        static props = { count: 0 };
        static shadow = true;
      }
      await flush();
      expect(warnText(warn)).not.toMatch(/ran define\(\) before/);
      expect(customElements.get(tag)).toBe(ProdEl);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("does not warn from the production dist build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: BuiltElement } = await import(
      pathToFileURL(distElement).href
    );
    const tag = uniqueName("je-prod-dist");
    class DistEl extends BuiltElement {
      static {
        this.define(tag);
      }
      static props = { count: 0 };
      static shadow = true;
    }
    await flush();
    expect(warnText(warn)).not.toMatch(/ran define\(\) before/);
    expect(customElements.get(tag)).toBe(DistEl);
  });

  it("warns from the development dist build", async () => {
    const distDev = resolve(__dirname, "../../../dist/element.dev.js");
    if (!existsSync(distDev)) return;

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: DevElement } = await import(
      pathToFileURL(distDev).href
    );
    const tag = uniqueName("je-dev-dist");
    class DevEl extends DevElement {
      static {
        this.define(tag);
      }
      static props = { count: 0 };
    }
    await flush();
    const text = warnText(warn);
    jodsFlush();
    expect(text).toMatch(new RegExp(tag));
    expect(text).toMatch(/static props/);
    expect(text).toMatch(/below static props and static shadow/);
    expect(customElements.get(tag)).toBe(DevEl);
  });
});
