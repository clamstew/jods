/**
 * Dev-only deep freeze of plain-object / array `static props` defaults
 * (issue #156). Tests run with NODE_ENV !== "production", so freeze applies.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

beforeEach(() => {
  document.body.innerHTML = "";
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("JodsElement static props default freeze", () => {
  it("throws TypeError on top-level array push and object writes, and warns once per prop", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class El extends JodsElement {
      static props = { items: [] as string[], meta: { n: 0 } };
      declare items: string[];
      declare meta: { n: number };
    }
    El.define(uniqueName("freeze-top"));
    const el = new El();
    document.body.appendChild(el);

    flush();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(
      /items/
    );
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(
      /meta/
    );
    expect(String(warn.mock.calls[0][0])).toMatch(/store\(\)/);
    expect(String(warn.mock.calls[0][0])).toMatch(/this\.items =/);
    expect(String(warn.mock.calls[1][0])).toMatch(/this\.meta =/);

    expect(() => el.items.push("x")).toThrow(TypeError);
    expect(() => {
      el.meta.n = 1;
    }).toThrow(TypeError);
    expect(el.items).toEqual([]);
    expect(el.meta.n).toBe(0);

    expect(El.observedAttributes).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("throws TypeError on nested object and array mutation", () => {
    class El extends JodsElement {
      static props = {
        config: { nested: [] as string[], inner: { a: 0 } },
      };
      declare config: { nested: string[]; inner: { a: number } };
    }
    El.define(uniqueName("freeze-nested"));
    const el = new El();
    document.body.appendChild(el);

    flush();
    expect(Object.isFrozen(el.config)).toBe(true);
    expect(Object.isFrozen(el.config.nested)).toBe(true);
    expect(Object.isFrozen(el.config.inner)).toBe(true);
    expect(() => el.config.nested.push("x")).toThrow(TypeError);
    expect(() => {
      el.config.inner.a = 1;
    }).toThrow(TypeError);
  });

  it("deep-freezes Object.create(null) plain-object defaults", () => {
    const bag = Object.create(null) as { n: number; nested: { a: number } };
    bag.n = 0;
    bag.nested = { a: 1 };
    class El extends JodsElement {
      static props = { bag };
      declare bag: { n: number; nested: { a: number } };
    }
    El.define(uniqueName("freeze-null-proto"));
    const el = new El();
    document.body.appendChild(el);

    flush();
    expect(Object.getPrototypeOf(el.bag)).toBeNull();
    expect(Object.isFrozen(el.bag)).toBe(true);
    expect(Object.isFrozen(el.bag.nested)).toBe(true);
    expect(() => {
      el.bag.n = 2;
    }).toThrow(TypeError);
    expect(() => {
      el.bag.nested.a = 3;
    }).toThrow(TypeError);
  });

  it("deep-freezes cyclic object and array defaults without stack overflow", () => {
    const obj: { n: number; self?: unknown } = { n: 1 };
    obj.self = obj;
    const arr: unknown[] = [];
    arr.push(arr);
    class El extends JodsElement {
      static props = { obj, arr };
      declare obj: { n: number; self?: unknown };
      declare arr: unknown[];
    }
    flush();
    expect(() => El.define(uniqueName("freeze-cycle"))).not.toThrow();
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(Object.isFrozen(el.obj)).toBe(true);
    expect(Object.isFrozen(el.arr)).toBe(true);
    expect(el.obj.self).toBe(el.obj);
    expect(el.arr[0]).toBe(el.arr);
    expect(() => {
      el.obj.n = 2;
    }).toThrow(TypeError);
    expect(() => el.arr.push("x")).toThrow(TypeError);
  });

  it("leaves store() proxy defaults mutable and reactive", async () => {
    const s = store({ n: 0, items: [] as string[] });
    class El extends JodsElement {
      static props = { data: s };
      declare data: typeof s;
      store = s;
      renderCount = 0;
      render() {
        this.renderCount++;
        this.textContent = `${this.data.n}:${this.data.items.join(",")}`;
      }
    }
    El.define(uniqueName("freeze-store"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.data).toBe(s);
    expect(Object.isFrozen(s)).toBe(false);
    expect(() => {
      s.n = 1;
    }).not.toThrow();
    expect(() => s.items.push("x")).not.toThrow();
    await tick();
    expect(el.data.n).toBe(1);
    expect(el.data.items).toEqual(["x"]);
    expect(el.textContent).toBe("1:x");
    expect(el.renderCount).toBeGreaterThan(1);
  });

  it("leaves callback defaults and non-plain class instances untouched", () => {
    const onSelect = () => "ok";
    const map = new Map<string, number>([["a", 1]]);
    const date = new Date("2020-01-01T00:00:00.000Z");
    class Box {
      n = 0;
    }
    const box = new Box();
    class El extends JodsElement {
      static props = { onSelect, map, date, box };
      declare onSelect: () => string;
      declare map: Map<string, number>;
      declare date: Date;
      declare box: Box;
    }
    El.define(uniqueName("freeze-skip"));
    const el = new El();
    document.body.appendChild(el);

    flush();
    expect(el.onSelect).toBe(onSelect);
    expect(el.onSelect()).toBe("ok");
    expect(Object.isFrozen(onSelect)).toBe(false);

    expect(el.map).toBe(map);
    expect(Object.isFrozen(map)).toBe(false);
    el.map.set("b", 2);
    flush();
    expect(el.map.get("b")).toBe(2);

    expect(el.date).toBe(date);
    expect(Object.isFrozen(date)).toBe(false);
    el.date.setUTCFullYear(2021);
    flush();
    expect(el.date.getUTCFullYear()).toBe(2021);

    expect(el.box).toBe(box);
    expect(Object.isFrozen(box)).toBe(false);
    el.box.n = 4;
    flush();
    expect(el.box.n).toBe(4);
  });

  it("allows immutable replacement and parent-passed props, and re-renders", async () => {
    class El extends JodsElement {
      static props = { items: [] as string[] };
      declare items: string[];
      renderCount = 0;
      render() {
        this.renderCount++;
        this.textContent = this.items.join(",");
      }
    }
    El.define(uniqueName("freeze-replace"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("");
    const afterConnect = el.renderCount;

    el.items = [...el.items, "x"];
    await tick();
    expect(el.items).toEqual(["x"]);
    expect(el.textContent).toBe("x");
    expect(el.renderCount).toBe(afterConnect + 1);
    expect(Object.isFrozen(el.items)).toBe(false);
    el.items.push("y");
    flush();
    expect(el.items).toEqual(["x", "y"]);

    const passed = ["p"];
    el.items = passed;
    await tick();
    expect(el.items).toBe(passed);
    expect(Object.isFrozen(passed)).toBe(false);
    expect(el.textContent).toBe("p");
    passed.push("q");
    flush();
    expect(el.items).toEqual(["p", "q"]);
    expect(el.textContent).toBe("p");
  });

  it("does not freeze defaults in the production dist build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;

    const { JodsElement: BuiltElement } = await import(
      pathToFileURL(distElement).href
    );
    class El extends BuiltElement {
      static props = { items: [] as string[] };
      declare items: string[];
    }
    El.define(uniqueName("freeze-prod"));
    const el = new El() as HTMLElement & { items: string[] };
    document.body.appendChild(el);
    flush();
    expect(Object.isFrozen(el.items)).toBe(false);
    el.items.push("x");
    flush();
    expect(el.items).toEqual(["x"]);
  });

  it("deep-freezes defaults in the development dist build", async () => {
    const distDev = resolve(__dirname, "../../../dist/element.dev.js");
    if (!existsSync(distDev)) return;

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: DevElement } = await import(
      pathToFileURL(distDev).href
    );
    const s = store({ n: 0 });
    const onSelect = () => "ok";
    class El extends DevElement {
      static props = {
        items: [] as string[],
        config: { nested: [] as string[], inner: { a: 0 } },
        data: s,
        onSelect,
      };
      declare items: string[];
      declare config: { nested: string[]; inner: { a: number } };
      declare data: typeof s;
      declare onSelect: () => string;
    }
    El.define(uniqueName("freeze-dev-dist"));
    const el = new El() as HTMLElement & {
      items: string[];
      config: { nested: string[]; inner: { a: number } };
      data: typeof s;
      onSelect: () => string;
    };
    document.body.appendChild(el);

    flush();
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(
      /items/
    );
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(
      /this\.items =/
    );
    expect(Object.isFrozen(el.items)).toBe(true);
    expect(Object.isFrozen(el.config)).toBe(true);
    expect(Object.isFrozen(el.config.nested)).toBe(true);
    expect(() => el.items.push("x")).toThrow(TypeError);
    expect(() => el.config.nested.push("x")).toThrow(TypeError);
    expect(() => {
      el.config.inner.a = 1;
    }).toThrow(TypeError);

    expect(el.data).toBe(s);
    expect(Object.isFrozen(s)).toBe(false);
    expect(() => {
      s.n = 1;
    }).not.toThrow();
    expect(el.onSelect).toBe(onSelect);
    expect(el.onSelect()).toBe("ok");
  });

  it("shares the core between dist index and element.dev for ESM and CJS", async () => {
    const distIndex = resolve(__dirname, "../../../dist/index.js");
    const distDev = resolve(__dirname, "../../../dist/element.dev.js");
    const distIndexCjs = resolve(__dirname, "../../../dist/index.cjs");
    const distDevCjs = resolve(__dirname, "../../../dist/element.dev.cjs");
    const bagJs = resolve(__dirname, "../../../dist/engine.js");
    const bagCjs = resolve(__dirname, "../../../dist/engine.cjs");
    if (
      !existsSync(distIndex) ||
      !existsSync(distDev) ||
      !existsSync(distIndexCjs) ||
      !existsSync(distDevCjs) ||
      !existsSync(bagJs) ||
      !existsSync(bagCjs)
    )
      return;

    flush();
    expect(readFileSync(distDev, "utf8")).toContain("./engine.js");
    expect(readFileSync(resolve(__dirname, "../../../dist/element.js"), "utf8")).toContain(
      "./engine.js"
    );
    expect(readFileSync(distDevCjs, "utf8")).toContain("./engine.cjs");
    expect(readFileSync(resolve(__dirname, "../../../dist/element.cjs"), "utf8")).toContain(
      "./engine.cjs"
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error ?? event.message);
    };
    window.addEventListener("error", onError);

    const { store: distStore } = await import(pathToFileURL(distIndex).href);
    const { JodsElement: DevElement } = await import(
      pathToFileURL(distDev).href
    );
    const s = distStore({ a: 1, b: 10 });
    class El extends DevElement {
      static props = { items: [] as string[] };
      declare items: string[];
      store = s;
      renderCount = 0;
      render() {
        this.renderCount++;
        this.textContent = `${s.a}:${this.items.length}`;
      }
    }
    const tag = uniqueName("freeze-dev-shared-bag");
    El.define(tag);
    const el = new El() as unknown as HTMLElement & {
      items: string[];
      renderCount: number;
    };
    flush();
    expect(() => document.body.appendChild(el)).not.toThrow();
    expect(errors).toEqual([]);
    expect(el.textContent).toBe("1:0");
    const afterConnect = el.renderCount;

    s.a = 2;
    await tick();
    expect(el.textContent).toBe("2:0");
    expect(el.renderCount).toBe(afterConnect + 1);

    s.b = 20;
    await tick();
    expect(el.renderCount).toBe(afterConnect + 1);
    expect(el.textContent).toBe("2:0");

    const itemWarns = warn.mock.calls.filter((c) =>
      String(c[0]).includes('static props "items"')
    );
    flush();
    expect(itemWarns).toHaveLength(1);
    expect(() => el.items.push("x")).toThrow(TypeError);

    const req = createRequire(pathToFileURL(distIndexCjs).href);
    const { store: cjsStore } = req(distIndexCjs) as {
      store: (init: { a: number; b: number }) => { a: number; b: number };
    };
    const { JodsElement: CjsElement } = req(distDevCjs) as {
      JodsElement: typeof DevElement;
    };
    const bagFromIndex = req(bagCjs);
    const bagFromDev = req(bagCjs);
    flush();
    expect(bagFromIndex).toBe(bagFromDev);

    const cs = cjsStore({ a: 1, b: 10 });
    class CjsEl extends CjsElement {
      store = cs;
      renderCount = 0;
      render() {
        this.renderCount++;
        this.textContent = String(cs.a);
      }
    }
    CjsEl.define(uniqueName("freeze-dev-shared-bag-cjs"));
    const cjsEl = new CjsEl() as unknown as HTMLElement & { renderCount: number };
    flush();
    expect(() => document.body.appendChild(cjsEl)).not.toThrow();
    expect(cjsEl.textContent).toBe("1");
    const cjsAfter = cjsEl.renderCount;
    cs.a = 2;
    await tick();
    expect(cjsEl.textContent).toBe("2");
    expect(cjsEl.renderCount).toBe(cjsAfter + 1);
    cs.b = 20;
    await tick();
    expect(cjsEl.renderCount).toBe(cjsAfter + 1);

    window.removeEventListener("error", onError);
  });
});
