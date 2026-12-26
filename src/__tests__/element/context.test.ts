/**
 * Scoped subtree store sharing: provide/consume (W3C context-request) + ancestor.
 */
import { describe, it, expect, beforeEach, afterEach, expectTypeOf } from "vitest";
import { store } from "../../core";
import {
  JodsElement,
  define,
  provide,
  consume,
  ancestor,
  type ContextRequestEventDetail,
} from "../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
});

type TabsStore = { active: string; unused: number };

const TABS_KEY = Symbol("tabs");

describe("provide / consume (W3C context-request)", () => {
  it("Light DOM parent -> nested child", () => {
    const host = document.createElement("div");
    const child = document.createElement("span");
    const deep = document.createElement("i");
    child.appendChild(deep);
    host.appendChild(child);
    document.body.appendChild(host);

    const value = { n: 1 };
    provide(host, "k", value);
    expect(consume(deep, "k")).toBe(value);
    expect(consume(deep, "missing")).toBeUndefined();
    expect(consume(deep, "missing", 42)).toBe(42);
  });

  it("Shadow DOM parent -> child inside Shadow DOM (closest fails)", () => {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    const child = document.createElement("span");
    root.appendChild(child);
    document.body.appendChild(host);

    const s = store({ active: "a", unused: 0 });
    provide(host, TABS_KEY, s);

    expect(child.closest("div")).toBeNull();
    expect(consume(child, TABS_KEY)).toBe(s);
  });

  it("Nested Shadow DOM (2+ boundaries)", () => {
    const outer = document.createElement("div");
    const outerRoot = outer.attachShadow({ mode: "open" });
    const mid = document.createElement("section");
    outerRoot.appendChild(mid);
    const midRoot = mid.attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    midRoot.appendChild(inner);
    document.body.appendChild(outer);

    const s = store({ active: "x", unused: 0 });
    provide(outer, TABS_KEY, s);

    expect(inner.closest("div")).toBeNull();
    expect(consume(inner, TABS_KEY)).toBe(s);
  });

  it("Shadow DOM parent with <slot> -> Light DOM slotted child", () => {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    root.appendChild(document.createElement("slot"));
    const slotted = document.createElement("span");
    host.appendChild(slotted);
    document.body.appendChild(host);

    const s = store({ active: "slot", unused: 0 });
    provide(host, TABS_KEY, s);

    expect(consume(slotted, TABS_KEY)).toBe(s);
  });

  it("nearest provider wins; outer still reachable for a different key", () => {
    const outer = document.createElement("div");
    const inner = document.createElement("div");
    const leaf = document.createElement("span");
    outer.appendChild(inner);
    inner.appendChild(leaf);
    document.body.appendChild(outer);

    const a = { id: "a" };
    const b = { id: "b" };
    provide(outer, "shared", a);
    provide(inner, "shared", b);
    provide(outer, "only-outer", a);

    expect(consume(leaf, "shared")).toBe(b);
    expect(consume(leaf, "only-outer")).toBe(a);
  });

  it("W3C interop: raw Lit-style request receives from provide()", () => {
    const host = document.createElement("div");
    const child = document.createElement("span");
    host.appendChild(child);
    document.body.appendChild(host);

    const s = store({ active: "lit", unused: 0 });
    provide(host, TABS_KEY, s);

    let got: unknown;
    const ev = new Event("context-request", {
      bubbles: true,
      composed: true,
    }) as Event & ContextRequestEventDetail<typeof s>;
    Object.assign(ev, {
      context: TABS_KEY,
      callback: (v: typeof s) => {
        got = v;
      },
    });
    child.dispatchEvent(ev);
    expect(got).toBe(s);
  });

  it("W3C interop: consume() receives from a raw Lit-style listener", () => {
    const host = document.createElement("div");
    const child = document.createElement("span");
    host.appendChild(child);
    document.body.appendChild(host);

    const s = store({ active: "raw", unused: 0 });
    host.addEventListener("context-request", (e) => {
      const ev = e as Event & ContextRequestEventDetail<typeof s>;
      if (ev.context !== TABS_KEY) return;
      ev.stopImmediatePropagation();
      ev.callback(s);
    });

    expect(consume(child, TABS_KEY)).toBe(s);
  });

  it("cleanup via returned unsubscribe", () => {
    const host = document.createElement("div");
    const child = document.createElement("span");
    host.appendChild(child);
    document.body.appendChild(host);

    const s = store({ active: "u", unused: 0 });
    const off = provide(host, TABS_KEY, s);
    expect(consume(child, TABS_KEY)).toBe(s);
    off();
    expect(consume(child, TABS_KEY)).toBeUndefined();
  });

  it("cleanup via { signal } on disconnect (JodsElement this.signal)", () => {
    const s = store({ active: "sig", unused: 0 });
    let child!: HTMLElement;

    class Host extends JodsElement {
      static shadow = true;
      onconnect() {
        provide(this, TABS_KEY, s, { signal: this.signal });
      }
      build(root: ShadowRoot) {
        child = document.createElement("span");
        root.appendChild(child);
      }
    }
    define(uniqueName("ctx-sig"), Host);
    const el = new Host();
    document.body.appendChild(el);
    expect(consume(child, TABS_KEY)).toBe(s);
    el.remove();
    expect(consume(child, TABS_KEY)).toBeUndefined();
  });
});

describe("ancestor (Shadow-crossing walk)", () => {
  it("Light DOM parent -> nested child by constructor and selector", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-light"), XHost);
    const host = new XHost();
    const child = document.createElement("span");
    const deep = document.createElement("i");
    child.appendChild(deep);
    host.appendChild(child);
    document.body.appendChild(host);

    expect(ancestor(deep, XHost)).toBe(host);
    expect(ancestor(deep, host.localName)).toBe(host);
  });

  it("Shadow DOM parent -> child inside Shadow DOM (closest fails)", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-shadow"), XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    const child = document.createElement("span");
    root.appendChild(child);
    document.body.appendChild(host);

    expect(child.closest(host.localName)).toBeNull();
    expect(ancestor(child, XHost)).toBe(host);
    expect(ancestor(child, host.localName)).toBe(host);
  });

  it("Nested Shadow DOM (2+ boundaries)", () => {
    class XOuter extends HTMLElement {}
    class XMid extends HTMLElement {}
    define(uniqueName("anc-outer"), XOuter);
    define(uniqueName("anc-mid"), XMid);
    const outer = new XOuter();
    const outerRoot = outer.attachShadow({ mode: "open" });
    const mid = new XMid();
    outerRoot.appendChild(mid);
    const midRoot = mid.attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    midRoot.appendChild(inner);
    document.body.appendChild(outer);

    expect(inner.closest(outer.localName)).toBeNull();
    expect(ancestor(inner, XMid)).toBe(mid);
    expect(ancestor(inner, XOuter)).toBe(outer);
  });

  it("Shadow DOM parent with <slot> -> Light DOM slotted child", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-slot"), XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    root.appendChild(document.createElement("slot"));
    const slotted = document.createElement("span");
    host.appendChild(slotted);
    document.body.appendChild(host);

    expect(ancestor(slotted, XHost)).toBe(host);
  });
});

describe("multi-instance tabs + JodsElement auto-track", () => {
  it("two <x-tabs> instances: mutate 1 only re-renders matching tab; unread key is ignored", async () => {
    type Tabs = ReturnType<typeof store<TabsStore>>;

    class XTabs extends JodsElement {
      static shadow = true;
      tabs = store<TabsStore>({ active: "a", unused: 0 });
      stopProvide?: () => void;

      onconnect() {
        this.stopProvide = provide(this, TABS_KEY, this.tabs, {
          signal: this.signal,
        });
      }

      build(root: ShadowRoot) {
        root.appendChild(document.createElement("slot"));
      }
    }

    class XTab extends JodsElement {
      static props = { name: "" };
      declare name: string;
      renders = 0;

      render() {
        this.renders++;
        const tabs = consume<Tabs>(this, TABS_KEY)!;
        // only `active` is read — writes to `unused` must not re-render
        this.dataset.on = tabs.active === this.name ? "1" : "0";
        this.textContent = this.name;
      }
    }

    const tabsName = uniqueName("x-tabs");
    const tabName = uniqueName("x-tab");
    define(tabsName, XTabs);
    define(tabName, XTab);

    const makeTree = () => {
      const tabs = new XTabs();
      const a = new XTab();
      a.name = "a";
      const b = new XTab();
      b.name = "b";
      tabs.append(a, b);
      return { tabs, a, b };
    };

    const t1 = makeTree();
    const t2 = makeTree();
    document.body.append(t1.tabs, t2.tabs);

    expect(t1.a.dataset.on).toBe("1");
    expect(t1.b.dataset.on).toBe("0");
    expect(t2.a.dataset.on).toBe("1");
    expect(t2.b.dataset.on).toBe("0");

    const r1a = t1.a.renders;
    const r1b = t1.b.renders;
    const r2a = t2.a.renders;
    const r2b = t2.b.renders;

    t1.tabs.tabs.active = "b";
    await tick();

    expect(t1.a.dataset.on).toBe("0");
    expect(t1.b.dataset.on).toBe("1");
    expect(t1.a.renders).toBe(r1a + 1);
    expect(t1.b.renders).toBe(r1b + 1);
    // instance 2 untouched
    expect(t2.a.dataset.on).toBe("1");
    expect(t2.b.dataset.on).toBe("0");
    expect(t2.a.renders).toBe(r2a);
    expect(t2.b.renders).toBe(r2b);

    const afterActive = t1.a.renders;
    t1.tabs.tabs.unused = 99;
    await tick();
    expect(t1.a.renders).toBe(afterActive);
    expect(t1.b.renders).toBe(r1b + 1);
    expect(t2.a.renders).toBe(r2a);
  });

  it("ancestor(this, XTabs)?.tabs types without annotations", () => {
    class XTabs extends JodsElement {
      tabs = store<TabsStore>({ active: "a", unused: 0 });
    }
    class XTab extends JodsElement {
      render() {
        // zero annotations: constructor overload infers XTabs, then .tabs
        const tabs = ancestor(this, XTabs)?.tabs;
        expectTypeOf(tabs).toMatchTypeOf<{ active: string } | undefined>();
        if (tabs) expectTypeOf(tabs.active).toEqualTypeOf<string>();
        const c = consume<TabsStore>(this, TABS_KEY);
        expectTypeOf(c).toEqualTypeOf<TabsStore | undefined>();
        void tabs;
        void c;
      }
    }
    define(uniqueName("type-tabs"), XTabs);
    define(uniqueName("type-tab"), XTab);
    const host = new XTabs();
    const tab = new XTab();
    host.appendChild(tab);
    document.body.appendChild(host);
  });
});
