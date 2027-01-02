/**
 * Plain-object `static props` on JodsElement (issue #133).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { h } from "../../h";
import { html } from "../../html";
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

type BadgeEl = JodsElement & {
  label: string;
  maxItems: number;
  disabled: boolean;
  user: { name: string } | null;
  renderCount: number;
};

function makeBadge() {
  class Badge extends JodsElement {
    static props = {
      label: "",
      maxItems: 10,
      disabled: false,
      user: null as { name: string } | null,
    };
    declare label: string;
    declare maxItems: number;
    declare disabled: boolean;
    declare user: { name: string } | null;
    renderCount = 0;
    render() {
      this.renderCount++;
      this.textContent = [
        this.label,
        this.maxItems,
        this.disabled,
        this.user ? this.user.name : "-",
      ].join("|");
    }
  }
  return Badge;
}

describe("JodsElement static props", () => {
  it("derives observedAttributes from primitive keys only: max-items, and maxitems for maxItems=", () => {
    const Badge = makeBadge();
    expect(Badge.observedAttributes.slice().sort()).toEqual(
      ["disabled", "label", "max-items", "maxitems"].sort()
    );
    expect(Badge.observedAttributes).not.toContain("user");
  });

  it("follows an attribute in the spelling of the prop", async () => {
    const name = uniqueName("x-badge");
    define(name, makeBadge());
    document.body.innerHTML = `<${name} maxItems="5"></${name}>`;
    const el = document.body.firstElementChild as BadgeEl;
    flush();
    expect(el.textContent).toBe("|5|false|-");
    el.setAttribute("maxItems", "6");
    await tick();
    expect(el.textContent).toBe("|6|false|-");
    el.setAttribute("max-items", "7");
    await tick();
    expect(el.textContent).toBe("|7|false|-");
  });

  it("reads both spellings with observedAttributes of your own", () => {
    for (const attribute of ["max-items", "maxItems"]) {
      const Badge = makeBadge(), name = uniqueName("x-badge");
      Object.assign(Badge, { observedAttributes: ["other"] });
      define(name, Badge);
      document.body.innerHTML = `<${name} ${attribute}="5" disabled></${name}>`;
      flush();
      expect(document.body.firstElementChild!.textContent).toBe("|5|true|-");
    }
  });

  it("leaves a getter of the parent class alone when a subclass has no props of its own", () => {
    class Parent extends JodsElement {
      static props = { size: 1, label: "a" };
      get size() {
        return 9;
      }
    }
    class Child extends Parent {}
    const name = uniqueName("x-child");
    define(name, Child);
    const el = document.createElement(name) as Child & { label: string };
    flush();
    expect([el.size, el.label]).toEqual([9, "a"]);
    el.label = "b";
    flush();
    expect(el.label).toBe("b");
  });

  it("works with frozen static props", async () => {
    class Frozen extends JodsElement {
      static props = Object.freeze({ size: 1 });
      declare size: number;
      render() {
        return [this.size];
      }
    }
    const name = uniqueName("x-frozen");
    define(name, Frozen);
    const el = document.body.appendChild(document.createElement(name)) as Frozen;
    el.size = 2;
    await tick();
    expect(el.textContent).toBe("2");
  });

  it("returns [] when a subclass has no static props", () => {
    class Bare extends JodsElement {}
    expect(Bare.observedAttributes).toEqual([]);
  });

  it("accepts assigned static observedAttributes without a setter TypeError", () => {
    class Sub extends JodsElement {}
    expect(() => {
      (Sub as unknown as { observedAttributes: string[] }).observedAttributes = [
        "foo",
        "bar-baz",
      ];
    }).not.toThrow();
    expect(Sub.observedAttributes).toEqual(["foo", "bar-baz"]);

    class Bare extends JodsElement {}
    Bare.observedAttributes = ["label"];
    expect(Bare.observedAttributes).toEqual(["label"]);
  });

  it("shares array and object defaults by reference across instances", () => {
    class El extends JodsElement {
      static props = { items: [] as string[], meta: { n: 0 } };
      declare items: string[];
      declare meta: { n: number };
      render() {
        this.textContent = `${this.items.join(",")}:${this.meta.n}`;
      }
    }
    El.define(uniqueName("props-shared-ref"));
    const a = new El();
    const b = new El();
    document.body.append(a, b);
    flush();
    expect(a.items).toBe(b.items);
    expect(a.meta).toBe(b.meta);
    expect(Object.isFrozen(a.items)).toBe(true);
    expect(Object.isFrozen(a.meta)).toBe(true);
    expect(() => a.items.push("x")).toThrow(TypeError);
    expect(b.items).toEqual([]);
  });

  it("uses defaults and typeof coercion for string / number / boolean / object", async () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-defaults"));
    const el = new Badge() as BadgeEl;
    document.body.appendChild(el);
    flush();
    expect(el.label).toBe("");
    expect(el.maxItems).toBe(10);
    expect(el.disabled).toBe(false);
    expect(el.user).toBeNull();
    expect(el.textContent).toBe("|10|false|-");

    el.setAttribute("label", "hi");
    el.setAttribute("max-items", "3");
    el.setAttribute("disabled", "");
    await tick();
    expect(el.label).toBe("hi");
    expect(el.maxItems).toBe(3);
    expect(el.disabled).toBe(true);
    expect(el.textContent).toBe("hi|3|true|-");
  });

  it("maps camelCase props to kebab-case attributes", async () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-kebab"));
    const badge = new Badge() as BadgeEl;
    document.body.appendChild(badge);
    badge.setAttribute("max-items", "42");
    await tick();
    expect(badge.maxItems).toBe(42);
  });

  it("coerces number attributes including 0, negative, float, NaN, empty, and removal", async () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-num"));
    const el = new Badge() as BadgeEl;
    document.body.appendChild(el);

    el.setAttribute("max-items", "0");
    await tick();
    expect(el.maxItems).toBe(0);

    el.setAttribute("max-items", "-5");
    await tick();
    expect(el.maxItems).toBe(-5);

    el.setAttribute("max-items", "3.14");
    await tick();
    expect(el.maxItems).toBe(3.14);

    el.setAttribute("max-items", "abc");
    await tick();
    expect(el.maxItems).toBe(10);

    el.setAttribute("max-items", "");
    await tick();
    expect(el.maxItems).toBe(10);

    el.setAttribute("max-items", "7");
    await tick();
    expect(el.maxItems).toBe(7);
    el.removeAttribute("max-items");
    await tick();
    expect(el.maxItems).toBe(10);
  });

  it("uses HTML presence semantics for boolean attributes", async () => {
    const Badge = makeBadge();
    const name = uniqueName("props-bool");
    Badge.define(name);
    document.body.innerHTML = `<${name} disabled></${name}>`;
    const el = document.body.firstElementChild as BadgeEl;
    flush();
    expect(el.disabled).toBe(true);

    el.setAttribute("disabled", "");
    await tick();
    expect(el.disabled).toBe(true);

    el.setAttribute("disabled", "false");
    await tick();
    expect(el.disabled).toBe(true);

    el.removeAttribute("disabled");
    await tick();
    expect(el.disabled).toBe(false);
  });

  it("treats boolean default true as false when the attribute is absent", () => {
    class El extends JodsElement {
      static props = { open: true };
      declare open: boolean;
      render() {
        this.textContent = String(this.open);
      }
    }
    const name = uniqueName("props-bool-true");
    El.define(name);
    document.body.innerHTML = `<${name}></${name}>`;
    const el = document.body.firstElementChild as JodsElement & { open: boolean };
    flush();
    expect(el.open).toBe(false);
    expect(el.textContent).toBe("false");
  });

  it("keeps object / array / null / undefined / function props JS-only", async () => {
    class El extends JodsElement {
      static props = {
        user: null as { name: string } | null,
        items: [] as string[],
        meta: undefined as { n: number } | undefined,
        onPing: undefined as (() => void) | undefined,
        tap: () => {},
      };
      declare user: { name: string } | null;
      declare items: string[];
      declare meta: { n: number } | undefined;
      declare onPing: (() => void) | undefined;
      declare tap: () => void;
      render() {
        this.textContent = [
          this.user ? this.user.name : "-",
          this.items.join(","),
          this.meta?.n ?? "-",
          typeof this.onPing,
          typeof this.tap,
        ].join("|");
      }
    }
    flush();
    expect(El.observedAttributes).toEqual([]);
    El.define(uniqueName("props-js"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("-||-|undefined|function");

    el.user = { name: "ada" };
    el.items = ["a", "b"];
    el.meta = { n: 2 };
    el.onPing = () => {};
    await tick();
    expect(el.textContent).toBe("ada|a,b|2|function|function");

    el.setAttribute("user", "ignored");
    el.setAttribute("items", "ignored");
    await tick();
    expect(el.user).toEqual({ name: "ada" });
    expect(el.items).toEqual(["a", "b"]);
  });

  it("updates from JS setters and skips Object.is no-ops", async () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-set"));
    const el = new Badge() as BadgeEl;
    document.body.appendChild(el);
    const afterConnect = el.renderCount;

    el.maxItems = 1;
    el.maxItems = 2;
    el.maxItems = 3;
    el.label = "a";
    el.label = "a";
    await tick();
    expect(el.renderCount - afterConnect).toBe(1);
    expect(el.textContent).toBe("a|3|false|-");

    const before = el.renderCount;
    el.maxItems = 3;
    el.label = "a";
    el.user = null;
    await tick();
    expect(el.renderCount).toBe(before);
  });

  it("does not reflect JS property writes to attributes", async () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-noreflect"));
    const el = new Badge() as BadgeEl;
    document.body.appendChild(el);
    el.label = "next";
    el.maxItems = 20;
    el.disabled = true;
    await tick();
    expect(el.getAttribute("label")).toBeNull();
    expect(el.getAttribute("max-items")).toBeNull();
    expect(el.hasAttribute("disabled")).toBe(false);
    expect(el.textContent).toBe("next|20|true|-");
  });

  it("rescues pre-upgrade own properties", async () => {
    const name = uniqueName("props-rescue");
    class Badge extends JodsElement {
      static props = { maxItems: 10, label: "", items: [] as string[] };
      declare maxItems: number;
      declare label: string;
      declare items: string[];
      render() {
        this.textContent = `${this.label}:${this.maxItems}:${this.items.join(",")}`;
      }
    }
    const el = document.createElement(name) as HTMLElement & {
      maxItems: number;
      label: string;
      items: string[];
    };
    el.maxItems = 99;
    el.label = "pre";
    el.items = ["x"];
    flush();
    expect(Object.prototype.hasOwnProperty.call(el, "maxItems")).toBe(true);
    customElements.define(name, Badge);
    document.body.appendChild(el);
    flush();
    expect(el.maxItems).toBe(99);
    expect(el.label).toBe("pre");
    expect(el.items).toEqual(["x"]);
    expect(el.textContent).toBe("pre:99:x");
    expect(Object.prototype.hasOwnProperty.call(el, "maxItems")).toBe(false);
  });

  it("lets an explicit JS property set before connect win over the default", () => {
    const Badge = makeBadge();
    Badge.define(uniqueName("props-preconnect"));
    const el = new Badge() as BadgeEl;
    el.maxItems = 20;
    el.label = "pre";
    document.body.appendChild(el);
    flush();
    expect(el.maxItems).toBe(20);
    expect(el.label).toBe("pre");
    expect(el.textContent).toBe("pre|20|false|-");
    expect(el.renderCount).toBe(1);
  });

  it("reads initial HTML attributes before the first paint", () => {
    const name = uniqueName("props-html");
    class Badge extends JodsElement {
      static props = { label: "", maxItems: 10, disabled: false };
      declare label: string;
      declare maxItems: number;
      declare disabled: boolean;
      renderCount = 0;
      render() {
        this.renderCount++;
        this.textContent = `${this.label}|${this.maxItems}|${this.disabled}`;
      }
    }
    Badge.define(name);
    document.body.innerHTML = `<${name} label="hi" max-items="5" disabled></${name}>`;
    const el = document.body.firstElementChild as JodsElement & {
      label: string;
      maxItems: number;
      disabled: boolean;
      renderCount: number;
    };
    flush();
    expect(el.label).toBe("hi");
    expect(el.maxItems).toBe(5);
    expect(el.disabled).toBe(true);
    expect(el.textContent).toBe("hi|5|true");
    expect(el.renderCount).toBe(1);
  });

  it("works with native customElements.define", async () => {
    const name = uniqueName("props-native");
    class Badge extends JodsElement {
      static props = { label: "x", count: 1 };
      declare label: string;
      declare count: number;
      render() {
        this.textContent = `${this.label}:${this.count}`;
      }
    }
    customElements.define(name, Badge);
    document.body.innerHTML = `<${name} label="y" count="5"></${name}>`;
    const el = document.body.firstElementChild as JodsElement & {
      label: string;
      count: number;
    };
    flush();
    expect(el.label).toBe("y");
    expect(el.count).toBe(5);
    expect(el.textContent).toBe("y:5");
    el.count = 8;
    await tick();
    expect(el.textContent).toBe("y:8");
  });

  it("works with jods define()", async () => {
    const name = uniqueName("props-define");
    class Badge extends JodsElement {
      static props = { label: "" };
      declare label: string;
      render() {
        this.textContent = this.label;
      }
    }
    define(name, Badge);
    const el = document.createElement(name) as JodsElement & { label: string };
    el.setAttribute("label", "ok");
    document.body.appendChild(el);
    flush();
    expect(el.label).toBe("ok");
    expect(el.textContent).toBe("ok");
    el.label = "next";
    await tick();
    expect(el.textContent).toBe("next");
  });

  it("inherits parent static props and supports a child with its own props", async () => {
    class Parent extends JodsElement {
      static props = { label: "p", maxItems: 2 };
      declare label: string;
      declare maxItems: number;
      render() {
        this.textContent = `${this.label}:${this.maxItems}`;
      }
    }
    class BareChild extends Parent {}
    class OwnChild extends Parent {
      static props = { ...Parent.props, label: "c", extra: "" };
      declare extra: string;
      render() {
        this.textContent = `${this.label}:${this.maxItems}:${this.extra}`;
      }
    }

    flush();
    expect(BareChild.observedAttributes.slice().sort()).toEqual(
      Parent.observedAttributes.slice().sort()
    );
    expect(OwnChild.observedAttributes).toContain("extra");
    expect(OwnChild.observedAttributes).toContain("max-items");

    BareChild.define(uniqueName("props-bare-child"));
    const bare = new BareChild();
    document.body.appendChild(bare);
    flush();
    expect(bare.textContent).toBe("p:2");
    bare.label = "z";
    await tick();
    expect(bare.textContent).toBe("z:2");

    const ownName = uniqueName("props-own-child");
    OwnChild.define(ownName);
    document.body.innerHTML = `<${ownName} label="L" max-items="9" extra="e"></${ownName}>`;
    const own = document.body.firstElementChild as OwnChild;
    flush();
    expect(own.textContent).toBe("L:9:e");
  });

  it("does not clobber a subclass getter / setter for a prop", async () => {
    class El extends JodsElement {
      static props = { label: "" };
      _label = "manual";
      get label() {
        return this._label;
      }
      set label(v: string) {
        this._label = v;
        this.update();
      }
      render() {
        this.textContent = this.label;
      }
    }
    El.define(uniqueName("props-manual"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.label).toBe("manual");
    el.label = "kept";
    await tick();
    expect(el.textContent).toBe("kept");
  });

  it("keeps subclass observedAttributes and attributeChangedCallback working", async () => {
    class El extends JodsElement {
      static props = { label: "" };
      static observedAttributes = ["extra"];
      declare label: string;
      extraVal = "";
      render() {
        this.textContent = `${this.label}:${this.extraVal}`;
      }
      attributeChangedCallback(
        name: string,
        oldVal: string | null,
        newVal: string | null
      ) {
        if (name === "extra") this.extraVal = newVal || "";
        super.attributeChangedCallback(name, oldVal, newVal);
      }
    }
    flush();
    expect(El.observedAttributes).toEqual(["extra"]);
    El.define(uniqueName("props-override"));
    const el = new El();
    document.body.appendChild(el);
    el.label = "via-prop";
    el.setAttribute("extra", "e");
    await tick();
    expect(el.textContent).toBe("via-prop:e");
  });

  it("leaves subclasses without static props unchanged", async () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("props-none"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("1");
    expect(paints).toBe(1);
    s.n = 2;
    await tick();
    expect(el.textContent).toBe("2");
    expect(paints).toBe(2);
    el.setAttribute("label", "x");
    await tick();
    expect(paints).toBe(2);
  });

  it("passes props from parent to child with jods/h and re-renders", async () => {
    const tag = uniqueName("props-h-child");
    const Badge = makeBadge();
    Badge.define(tag);
    const s = store({
      label: "a",
      maxItems: 3,
      disabled: false,
      user: { name: "ada" } as { name: string } | null,
    });
    class Parent extends JodsElement {
      store = s;
      render() {
        this.root.replaceChildren(
          h(tag, {
            label: s.label,
            maxItems: s.maxItems,
            disabled: s.disabled,
            ".user": s.user,
          })
        );
      }
    }
    Parent.define(uniqueName("props-h-parent"));
    const parent = new Parent();
    document.body.appendChild(parent);
    const child = parent.firstElementChild as BadgeEl;
    flush();
    expect(child.textContent).toBe("a|3|false|ada");

    s.label = "b";
    s.maxItems = 8;
    s.disabled = true;
    s.user = { name: "grace" };
    await tick();
    const next = parent.firstElementChild as BadgeEl;
    flush();
    expect(next.label).toBe("b");
    expect(next.maxItems).toBe(8);
    expect(next.disabled).toBe(true);
    expect(next.user).toEqual({ name: "grace" });
    expect(next.textContent).toBe("b|8|true|grace");
  });

  it("passes props from parent to child with jods/html and re-renders", async () => {
    const tag = uniqueName("props-html-child");
    const Badge = makeBadge();
    Badge.define(tag);
    const strings = Object.assign(
      [
        `<${tag} .user=`,
        ` label=`,
        ` ?disabled=`,
        ` max-items=`,
        `></${tag}>`,
      ],
      {
        raw: [
          `<${tag} .user=`,
          ` label=`,
          ` ?disabled=`,
          ` max-items=`,
          `></${tag}>`,
        ],
      }
    ) as unknown as TemplateStringsArray;

    const s = store({
      label: "a",
      maxItems: 3,
      disabled: false,
      user: { name: "ada" } as { name: string } | null,
    });
    class Parent extends JodsElement {
      store = s;
      render() {
        return html(strings, s.user, s.label, s.disabled, s.maxItems);
      }
    }
    Parent.define(uniqueName("props-html-parent"));
    const parent = new Parent();
    document.body.appendChild(parent);
    const child = parent.firstElementChild as BadgeEl;
    flush();
    expect(child.user).toEqual({ name: "ada" });
    expect(child.label).toBe("a");
    expect(child.disabled).toBe(false);
    expect(child.maxItems).toBe(3);
    await tick();
    expect(child.textContent).toBe("a|3|false|ada");

    s.label = "b";
    s.maxItems = 8;
    s.disabled = true;
    s.user = { name: "grace" };
    await tick();
    const next = parent.firstElementChild as BadgeEl;
    flush();
    expect(next).toBe(child);
    expect(next.label).toBe("b");
    expect(next.maxItems).toBe(8);
    expect(next.disabled).toBe(true);
    expect(next.user).toEqual({ name: "grace" });
    expect(next.textContent).toBe("b|8|true|grace");
  });
});
