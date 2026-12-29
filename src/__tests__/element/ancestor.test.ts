/**
 * Shadow-crossing ancestor lookup for multi-instance Web Components.
 */
import { describe, it, expect, beforeEach, afterEach, expectTypeOf } from "vitest";
import { store } from "../../core";
import { JodsElement, define, ancestor } from "../../element";
import { flush } from "../../index";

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

describe("ancestor (Shadow-crossing walk)", () => {
  it("Light DOM parent -> nested child by constructor and selector", () => {
    class XHost extends HTMLElement {}
    const tag = uniqueName("anc-light");
    define(tag, XHost);
    const host = new XHost();
    const child = document.createElement("span");
    const deep = document.createElement("i");
    child.appendChild(deep);
    host.appendChild(child);
    document.body.appendChild(host);

    flush();
    expect(ancestor(deep, XHost)).toBe(host);
    expect(ancestor(deep, tag)).toBe(host);
    expect(ancestor(deep, host.localName)).toBe(host);
  });

  it("Shadow DOM parent -> child inside Shadow DOM (closest fails)", () => {
    class XHost extends HTMLElement {}
    const tag = uniqueName("anc-shadow");
    define(tag, XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    const child = document.createElement("span");
    root.appendChild(child);
    document.body.appendChild(host);

    flush();
    expect(child.closest(tag)).toBeNull();
    expect(ancestor(child, XHost)).toBe(host);
    expect(ancestor(child, tag)).toBe(host);
  });

  it("Nested Shadow DOM (2+ boundaries)", () => {
    class XOuter extends HTMLElement {}
    class XMid extends HTMLElement {}
    const outerTag = uniqueName("anc-outer");
    const midTag = uniqueName("anc-mid");
    define(outerTag, XOuter);
    define(midTag, XMid);
    const outer = new XOuter();
    const outerRoot = outer.attachShadow({ mode: "open" });
    const mid = new XMid();
    outerRoot.appendChild(mid);
    const midRoot = mid.attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    midRoot.appendChild(inner);
    document.body.appendChild(outer);

    flush();
    expect(inner.closest(outerTag)).toBeNull();
    expect(ancestor(inner, XMid)).toBe(mid);
    expect(ancestor(inner, XOuter)).toBe(outer);
    expect(ancestor(inner, midTag)).toBe(mid);
    expect(ancestor(inner, outerTag)).toBe(outer);
  });

  it("Shadow DOM parent with <slot> -> Light DOM slotted child", () => {
    class XHost extends HTMLElement {}
    const tag = uniqueName("anc-slot");
    define(tag, XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    root.appendChild(document.createElement("slot"));
    const slotted = document.createElement("span");
    host.appendChild(slotted);
    document.body.appendChild(host);

    flush();
    expect(ancestor(slotted, XHost)).toBe(host);
    expect(ancestor(slotted, tag)).toBe(host);
  });

  it("finds a wrapper around <slot> through assignedSlot", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-slot-wrap"), XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    const wrap = document.createElement("div");
    wrap.className = "around-slot";
    wrap.appendChild(document.createElement("slot"));
    root.appendChild(wrap);
    const slotted = document.createElement("span");
    host.appendChild(slotted);
    document.body.appendChild(host);

    flush();
    expect(slotted.assignedSlot).toBe(wrap.querySelector("slot"));
    expect(ancestor(slotted, "div.around-slot")).toBe(wrap);
    expect(ancestor(slotted, XHost)).toBe(host);
  });

  it("nested <slot> chains across two shadow roots", () => {
    class XOuter extends HTMLElement {}
    class XInner extends HTMLElement {}
    const outerTag = uniqueName("anc-slot-outer");
    const innerTag = uniqueName("anc-slot-inner");
    define(outerTag, XOuter);
    define(innerTag, XInner);

    const outer = new XOuter();
    const outerRoot = outer.attachShadow({ mode: "open" });
    const outerWrap = document.createElement("div");
    outerWrap.className = "outer-slot-wrap";
    outerWrap.appendChild(document.createElement("slot"));
    outerRoot.appendChild(outerWrap);

    const inner = new XInner();
    const innerRoot = inner.attachShadow({ mode: "open" });
    const innerWrap = document.createElement("div");
    innerWrap.className = "inner-slot-wrap";
    innerWrap.appendChild(document.createElement("slot"));
    innerRoot.appendChild(innerWrap);

    const slotted = document.createElement("span");
    inner.appendChild(slotted);
    outer.appendChild(inner);
    document.body.appendChild(outer);

    flush();
    expect(inner.assignedSlot).toBe(outerWrap.querySelector("slot"));
    expect(slotted.assignedSlot).toBe(innerWrap.querySelector("slot"));
    expect(ancestor(slotted, "div.inner-slot-wrap")).toBe(innerWrap);
    expect(ancestor(slotted, "div.outer-slot-wrap")).toBe(outerWrap);
    expect(ancestor(slotted, XInner)).toBe(inner);
    expect(ancestor(slotted, XOuter)).toBe(outer);
    expect(ancestor(slotted, innerTag)).toBe(inner);
    expect(ancestor(slotted, outerTag)).toBe(outer);
  });

  it("closed shadow roots fall back when assignedSlot is null", () => {
    class XHost extends HTMLElement {}
    const tag = uniqueName("anc-closed-slot");
    define(tag, XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "closed" });
    const wrap = document.createElement("div");
    wrap.className = "closed-slot-wrap";
    wrap.appendChild(document.createElement("slot"));
    root.appendChild(wrap);
    const slotted = document.createElement("span");
    host.appendChild(slotted);
    document.body.appendChild(host);

    flush();
    expect(slotted.assignedSlot).toBeNull();
    expect(ancestor(slotted, XHost)).toBe(host);
    expect(ancestor(slotted, tag)).toBe(host);
    expect(ancestor(slotted, "div.closed-slot-wrap", { optional: true })).toBeNull();
    expect(ancestor(slotted, "x-missing", { optional: true })).toBeNull();
  });

  it("walks from a ShadowRoot via host", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-root"), XHost);
    const host = new XHost();
    const root = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);

    flush();
    expect(ancestor(root, XHost)).toBe(host);
  });

  it("does not match the starting node itself", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-self"), XHost);
    const host = new XHost();
    document.body.appendChild(host);

    flush();
    expect(ancestor(host, XHost, { optional: true })).toBeNull();
    expect(ancestor(host, host.localName, { optional: true })).toBeNull();
  });

  it("nearest matching ancestor wins", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-near"), XHost);
    const outer = new XHost();
    const inner = new XHost();
    const leaf = document.createElement("span");
    inner.appendChild(leaf);
    outer.appendChild(inner);
    document.body.appendChild(outer);

    flush();
    expect(ancestor(leaf, XHost)).toBe(inner);
  });

  it("returns null with { optional: true } when nothing matches, including a disconnected node", () => {
    class XHost extends HTMLElement {}
    define(uniqueName("anc-miss"), XHost);
    const orphan = document.createElement("span");
    const host = new XHost();
    const child = document.createElement("i");
    host.appendChild(child);

    flush();
    expect(ancestor(orphan, XHost, { optional: true })).toBeNull();
    expect(ancestor(orphan, "x-missing", { optional: true })).toBeNull();
    expect(ancestor(child, "x-missing", { optional: true })).toBeNull();
    expect(ancestor(document.body, XHost, { optional: true })).toBeNull();
    expect(ancestor(child, XHost)).toBe(host);
  });

  it("throws when a class target has no matching ancestor", () => {
    class XTabs extends HTMLElement {}
    class XTab extends HTMLElement {}
    const tabsTag = uniqueName("x-tabs");
    const tabTag = uniqueName("x-tab");
    define(tabsTag, XTabs);
    define(tabTag, XTab);
    const tab = new XTab();
    document.body.appendChild(tab);

    flush();
    expect(() => ancestor(tab, XTabs)).toThrow(`<${tabTag}> must be inside <${tabsTag}>`);
    expect(ancestor(tab, XTabs, { optional: true })).toBeNull();
  });

  it("throws when a selector target has no matching ancestor", () => {
    const foo = document.createElement("x-foo");
    document.body.appendChild(foo);

    flush();
    expect(() => ancestor(foo, "div.wrap")).toThrow(
      '<x-foo> has no ancestor matching "div.wrap"'
    );
    expect(ancestor(foo, "div.wrap", { optional: true })).toBeNull();
  });

  it("falls back to the constructor name when the class is unregistered", () => {
    class LooseHost extends HTMLElement {}
    const child = document.createElement("span");
    document.body.appendChild(child);

    flush();
    expect(() => ancestor(child, LooseHost)).toThrow("<span> must be inside <LooseHost>");
  });

  it("uses a generic word when the start node or class has no tag name", () => {
    const text = document.createTextNode("x");
    document.body.appendChild(text);
    flush();
    expect(() => ancestor(text, "div.wrap")).toThrow(
      '<node> has no ancestor matching "div.wrap"'
    );

    const child = document.createElement("span");
    document.body.appendChild(child);
    flush();
    expect(() => ancestor(child, class extends HTMLElement {})).toThrow(
      "<span> must be inside <anonymous>"
    );
  });

  it("selector lookup uses Element.matches, including compound selectors", () => {
    const host = document.createElement("section");
    host.className = "tabs";
    host.id = "main-tabs";
    const child = document.createElement("span");
    host.appendChild(child);
    document.body.appendChild(host);

    flush();
    expect(ancestor(child, "section.tabs")).toBe(host);
    expect(ancestor(child, "#main-tabs")).toBe(host);
    expect(ancestor(child, "section.other", { optional: true })).toBeNull();
  });
});

describe("multi-instance tabs + JodsElement auto-track", () => {
  it("two <x-tabs> instances: mutate 1 only re-renders matching tab; unread key is ignored", async () => {
    class XTabs extends JodsElement {
      static shadow = true;
      tabs = store<TabsStore>({ active: "a", unused: 0 });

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
        const tabs = ancestor(this, XTabs).tabs;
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

    flush();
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

  it("ancestor(this, XTabs) types without annotations", () => {
    const tabsTag = uniqueName("type-tabs");
    class XTabs extends JodsElement {
      tabs = store<TabsStore>({ active: "a", unused: 0 });
    }
    class XTab extends JodsElement {
      render() {
        const host = ancestor(this, XTabs);
        expectTypeOf(host).toEqualTypeOf<XTabs>();
        const { tabs } = ancestor(this, XTabs);
        expectTypeOf(tabs).toMatchTypeOf<{ active: string }>();
        expectTypeOf(tabs.active).toEqualTypeOf<string>();
        const optionalHost = ancestor(this, XTabs, { optional: true });
        expectTypeOf(optionalHost).toEqualTypeOf<XTabs | null>();
        const requiredHost = ancestor(this, XTabs, { optional: false });
        expectTypeOf(requiredHost).toEqualTypeOf<XTabs>();
        const flag = false as boolean;
        const flaggedHost = ancestor(this, XTabs, { optional: flag });
        expectTypeOf(flaggedHost).toEqualTypeOf<XTabs | null>();
        const bySelector = ancestor(this, tabsTag);
        expectTypeOf(bySelector).toEqualTypeOf<Element>();
        const optionalSelector = ancestor(this, tabsTag, { optional: true });
        expectTypeOf(optionalSelector).toEqualTypeOf<Element | null>();
        const requiredSelector = ancestor(this, tabsTag, { optional: false });
        expectTypeOf(requiredSelector).toEqualTypeOf<Element>();
        const flaggedSelector = ancestor(this, tabsTag, { optional: flag });
        expectTypeOf(flaggedSelector).toEqualTypeOf<Element | null>();
        const asTabs = ancestor<XTabs>(this, tabsTag);
        expectTypeOf(asTabs).toEqualTypeOf<XTabs>();
        const optionalTabs = ancestor<XTabs>(this, tabsTag, { optional: true });
        expectTypeOf(optionalTabs).toEqualTypeOf<XTabs | null>();
        const requiredTabs = ancestor<XTabs>(this, tabsTag, { optional: false });
        expectTypeOf(requiredTabs).toEqualTypeOf<XTabs>();
        const flaggedTabs = ancestor<XTabs>(this, tabsTag, { optional: flag });
        expectTypeOf(flaggedTabs).toEqualTypeOf<XTabs | null>();
        abstract class BaseTabs extends JodsElement {
          tabs = store<TabsStore>({ active: "a", unused: 0 });
        }
        // Type-only: BaseTabs is not in this tree, so the default call would throw.
        if (false as boolean) {
          const fromAbstract = ancestor(this, BaseTabs);
          expectTypeOf(fromAbstract).toEqualTypeOf<BaseTabs>();
          const optionalAbstract = ancestor(this, BaseTabs, { optional: true });
          expectTypeOf(optionalAbstract).toEqualTypeOf<BaseTabs | null>();
        }
        void host;
        void tabs;
        void optionalHost;
        void requiredHost;
        void flaggedHost;
        void bySelector;
        void optionalSelector;
        void requiredSelector;
        void flaggedSelector;
        void asTabs;
        void optionalTabs;
        void requiredTabs;
        void flaggedTabs;
      }
    }
    define(tabsTag, XTabs);
    define(uniqueName("type-tab"), XTab);
    const host = new XTabs();
    const tab = new XTab();
    host.appendChild(tab);
    document.body.appendChild(host);
  });
});
