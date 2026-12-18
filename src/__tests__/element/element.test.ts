/**
 * Web Components pattern + `jods/element` helper tests (issue #81 + follow-up).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store, computed } from "../../core";
import { JodsElement, define } from "../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

/** Plain-class recipe — build-once guard lives in the subclass. */
function makePlainCounter(s: {
  count: number;
  subscribe: (fn: () => void) => () => void;
}) {
  class PlainCounter extends HTMLElement {
    built = false;
    stop: (() => void) | null = null;
    queued = false;
    renderCount = 0;

    connectedCallback() {
      if (!this.built) {
        this.built = true;
        this.innerHTML = `<b></b>`;
      }
      if (this.stop) return;
      let first = true;
      this.stop = s.subscribe(() => (first ? this.render() : this.schedule()));
      first = false;
    }

    disconnectedCallback() {
      this.stop?.();
      this.stop = null;
      this.queued = false;
    }

    schedule() {
      if (this.queued) return;
      this.queued = true;
      queueMicrotask(() => {
        if (!this.queued) return;
        this.queued = false;
        this.render();
      });
    }

    render() {
      this.renderCount++;
      const b = this.querySelector("b");
      if (b) b.textContent = String(s.count);
    }
  }
  return PlainCounter;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Web Components plain pattern", () => {
  it("initial render is synchronous", () => {
    const s = store({ count: 7 });
    const C = makePlainCounter(s);
    define(uniqueName("plain-init"), C);
    const el = new C();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("7");
  });

  it("re-renders on mutation", async () => {
    const s = store({ count: 0 });
    const C = makePlainCounter(s);
    define(uniqueName("plain-mut"), C);
    const el = new C();
    document.body.appendChild(el);
    s.count++;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("1");
  });

  it("reads the live store, not the snapshot arg (fine-grained)", async () => {
    const s = store({ a: 1, b: 1 });
    let renders = 0;
    class El extends HTMLElement {
      stop: (() => void) | null = null;
      queued = false;
      connectedCallback() {
        let first = true;
        this.stop = s.subscribe(() =>
          first ? this.render() : this.schedule()
        );
        first = false;
      }
      disconnectedCallback() {
        this.stop?.();
        this.stop = null;
        this.queued = false;
      }
      schedule() {
        if (this.queued) return;
        this.queued = true;
        queueMicrotask(() => {
          if (!this.queued) return;
          this.queued = false;
          this.render();
        });
      }
      render() {
        renders++;
        this.textContent = String(s.a);
      }
    }
    define(uniqueName("plain-fg"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.b = 99;
    await tick();
    expect(renders).toBe(1);
    s.a = 2;
    await tick();
    expect(renders).toBe(2);
  });

  it("sync mutations and count++ coalesce when batched by the recipe", async () => {
    const s = store({ count: 0, a: 0, b: 0, c: 0 });
    let renders = 0;
    class El extends HTMLElement {
      stop: (() => void) | null = null;
      queued = false;
      connectedCallback() {
        let first = true;
        this.stop = s.subscribe(() =>
          first ? this.render() : this.schedule()
        );
        first = false;
      }
      disconnectedCallback() {
        this.stop?.();
        this.stop = null;
        this.queued = false;
      }
      schedule() {
        if (this.queued) return;
        this.queued = true;
        queueMicrotask(() => {
          if (!this.queued) return;
          this.queued = false;
          this.render();
        });
      }
      render() {
        renders++;
        this.textContent = `${s.count}:${s.a}${s.b}${s.c}`;
      }
    }
    define(uniqueName("plain-batch"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.a = 1;
    s.b = 2;
    s.c = 3;
    await tick();
    expect(renders).toBe(2);
    s.count++;
    await tick();
    expect(renders).toBe(3);
    expect(document.body.firstElementChild!.textContent).toBe("1:123");
  });

  it("unsubscribes on disconnect; reconnect shows fresh state", async () => {
    const s = store({ count: 0 });
    const C = makePlainCounter(s);
    define(uniqueName("plain-life"), C);
    const el = new C() as InstanceType<ReturnType<typeof makePlainCounter>>;
    document.body.appendChild(el);
    const afterConnect = el.renderCount;
    el.remove();
    s.count = 5;
    await tick();
    expect(el.renderCount).toBe(afterConnect);
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("5");
  });
});

describe("JodsElement helper (jods/element)", () => {
  it("initial render is synchronous via build + render", () => {
    const s = store({ count: 3 });
    class Counter extends JodsElement {
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        root.append((this.b = document.createElement("b")));
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("je-init"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("3");
  });

  it("re-renders on mutation", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        root.append((this.b = document.createElement("b")));
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("je-mut"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    s.count = 9;
    await tick();
    expect(el.b.textContent).toBe("9");
  });

  it("build runs once across remove/re-append and move", () => {
    const s = store({ count: 0 });
    let builds = 0;
    class El extends JodsElement {
      store = s;
      build() {
        builds++;
        this.textContent = "x";
      }
      render() {
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-build-once"), El);
    const el = new El();
    const a = document.createElement("div");
    const b = document.createElement("div");
    document.body.append(a, b);
    a.appendChild(el);
    expect(builds).toBe(1);
    el.remove();
    a.appendChild(el);
    expect(builds).toBe(1);
    b.appendChild(el); // move: disconnect then connect
    expect(builds).toBe(1);
  });

  it("elements without build (render-only) still work", async () => {
    const s = store({ count: 4 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-nobuild"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("4");
    s.count = 5;
    await tick();
    expect(el.textContent).toBe("5");
  });

  it("root is the host in light DOM and the shadow root when shadow is on", () => {
    const s = store({ n: 0 });
    class Light extends JodsElement {
      store = s;
      build(root: ParentNode) {
        expect(root).toBe(this);
        expect(this.root).toBe(this);
      }
    }
    class Shadowed extends JodsElement {
      static shadow = true;
      store = s;
      build(root: ParentNode) {
        expect(root).toBe(this.shadowRoot);
        expect(this.root).toBe(this.shadowRoot);
        expect(this.root).not.toBe(this);
      }
    }
    define(uniqueName("je-root-l"), Light);
    define(uniqueName("je-root-s"), Shadowed);
    document.body.append(new Light(), new Shadowed());
  });

  it("attachShadow is called only once; existing shadowRoot is reused", () => {
    const s = store({ n: 0 });
    class El extends JodsElement {
      static shadow = true;
      store = s;
      build(root: ParentNode) {
        (root as ShadowRoot).innerHTML = `<span></span>`;
      }
      render() {
        this.root.querySelector("span")!.textContent = String(s.n);
      }
    }
    define(uniqueName("je-shadow-once"), El);
    const el = new El();
    // Declarative-style: pre-attach before connect
    const existing = el.attachShadow({ mode: "open" });
    const spy = vi.spyOn(el, "attachShadow");
    document.body.appendChild(el);
    expect(spy).not.toHaveBeenCalled();
    expect(el.shadowRoot).toBe(existing);
    expect(el.root).toBe(existing);
    el.remove();
    document.body.appendChild(el);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("shadow-mode listeners on nodes inside root fire (not host retargeting)", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      static shadow = true;
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        const btn = document.createElement("button");
        btn.textContent = "+";
        // Listen on the button inside root — host listeners see retargeted targets
        btn.onclick = () => s.count++;
        this.b = document.createElement("b");
        root.append(btn, this.b);
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("je-shadow-evt"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    expect(el.shadowRoot).toBeTruthy();
    el.shadowRoot!.querySelector("button")!.click();
    await tick();
    expect(el.b.textContent).toBe("1");
  });

  it("a burst of mutations including count++ renders once", async () => {
    const s = store({ count: 0, a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.count}:${s.a}${s.b}`;
      }
    }
    define(uniqueName("je-burst"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.a = 1;
    s.b = 2;
    s.count++;
    await tick();
    expect(renders).toBe(2);
    expect(document.body.firstElementChild!.textContent).toBe("1:12");
  });

  it("reads the live store, not the snapshot (fine-grained)", async () => {
    const s = store({ a: 1, b: 1 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.a);
      }
    }
    define(uniqueName("je-fg"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.b = 42;
    await tick();
    expect(renders).toBe(1);
    s.a = 2;
    await tick();
    expect(renders).toBe(2);
  });

  it("nested mutation updates", async () => {
    const s = store({ user: { name: "a" }, items: [{ done: false }] });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = `${s.user.name}:${s.items[0].done}`;
      }
    }
    define(uniqueName("je-nest"), El);
    const el = new El();
    document.body.appendChild(el);
    s.user.name = "x";
    await tick();
    expect(el.textContent).toBe("x:false");
    s.items[0].done = true;
    await tick();
    expect(el.textContent).toBe("x:true");
  });

  it("array mutations update", async () => {
    const s = store({ items: ["a"] as string[] });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = s.items.join(",");
      }
    }
    define(uniqueName("je-arr"), El);
    const el = new El();
    document.body.appendChild(el);
    s.items.push("b");
    await tick();
    expect(el.textContent).toBe("a,b");
    s.items.splice(0, 1);
    await tick();
    expect(el.textContent).toBe("b");
  });

  it("computed values update", async () => {
    const s = store({ count: 2 }) as {
      count: number;
      double?: number;
      subscribe: (fn: () => void) => () => void;
    } & ReturnType<typeof store>;
    s.double = computed(() => s.count * 2);
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.double);
      }
    }
    define(uniqueName("je-comp"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("4");
    s.count = 5;
    await tick();
    expect(el.textContent).toBe("10");
  });

  it("store.batch() gives one render", async () => {
    const s = store({ a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.a}${s.b}`;
      }
    }
    define(uniqueName("je-sbatch"), El);
    document.body.appendChild(new El());
    s.batch(() => {
      s.a = 1;
      s.b = 2;
    });
    await tick();
    expect(renders).toBe(2);
  });

  it("unsubscribes on disconnect; reconnect shows fresh state sync", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-life"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);
    el.remove();
    s.count = 42;
    await tick();
    expect(renders).toBe(1);
    document.body.appendChild(el);
    expect(el.textContent).toBe("42");
    expect(renders).toBe(2);
  });

  it("moving a node ends up subscribed exactly once", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-move"), El);
    const el = new El();
    const a = document.createElement("div");
    const b = document.createElement("div");
    document.body.append(a, b);
    a.appendChild(el);
    expect(renders).toBe(1);
    b.appendChild(el);
    expect(renders).toBe(2);
    s.count = 1;
    await tick();
    expect(renders).toBe(3);
  });

  it("connect twice without disconnect does not double-subscribe", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-dbl"), El);
    const el = new El();
    document.body.appendChild(el);
    el.connectedCallback();
    expect(renders).toBe(1);
    s.count = 1;
    await tick();
    expect(renders).toBe(2);
  });

  it("onconnect / ondisconnect run around subscribe without a build guard", () => {
    const s = store({ count: 0 });
    const calls: string[] = [];
    class El extends JodsElement {
      store = s;
      build() {
        calls.push("build");
      }
      onconnect() {
        calls.push("onconnect");
      }
      ondisconnect() {
        calls.push("ondisconnect");
      }
      render() {
        calls.push("render");
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-hooks"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(calls).toEqual(["build", "onconnect", "render"]);
    el.remove();
    expect(calls).toEqual(["build", "onconnect", "render", "ondisconnect"]);
    document.body.appendChild(el);
    expect(calls).toEqual([
      "build",
      "onconnect",
      "render",
      "ondisconnect",
      "onconnect",
      "render",
    ]);
  });

  it("multiple elements share one store", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      render() {
        this.textContent = `c:${s.count}`;
      }
    }
    class Summary extends JodsElement {
      store = s;
      render() {
        this.textContent = `s:${s.count}`;
      }
    }
    define(uniqueName("je-share-c"), Counter);
    define(uniqueName("je-share-s"), Summary);
    const c1 = new Counter();
    const c2 = new Counter();
    const sum = new Summary();
    document.body.append(c1, c2, sum);
    s.count = 3;
    await tick();
    expect(c1.textContent).toBe("c:3");
    expect(c2.textContent).toBe("c:3");
    expect(sum.textContent).toBe("s:3");
  });

  it("one element, several stores — either change re-renders once per microtask", async () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        renders++;
        this.textContent = `${a.n}/${b.n}`;
      }
    }
    define(uniqueName("je-multi"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(2); // one sync render per store's initial subscribe
    const after = renders;
    a.n = 1;
    b.n = 2;
    await tick();
    expect(renders - after).toBe(1);
    expect(el.textContent).toBe("1/2");
  });

  it("events on nodes from build survive re-render", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        const btn = document.createElement("button");
        btn.onclick = () => s.count++;
        this.b = document.createElement("b");
        root.append(btn, this.b);
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("je-evt"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    el.querySelector("button")!.click();
    await tick();
    expect(el.b.textContent).toBe("1");
    el.querySelector("button")!.click();
    await tick();
    expect(el.b.textContent).toBe("2");
  });

  it("input state survives unrelated updates", async () => {
    const s = store({ draft: "hi", other: 0 });
    class Form extends JodsElement {
      store = s;
      declare input: HTMLInputElement;
      declare span: HTMLElement;
      build(root: ParentNode) {
        this.input = document.createElement("input");
        this.span = document.createElement("span");
        this.input.oninput = () => {
          s.draft = this.input.value;
        };
        root.append(this.input, this.span);
      }
      render() {
        if (this.input.value !== s.draft) this.input.value = s.draft;
        this.span.textContent = String(s.other);
      }
    }
    define(uniqueName("je-input"), Form);
    const el = new Form();
    document.body.appendChild(el);
    el.input.focus();
    el.input.value = "hello";
    el.input.setSelectionRange(5, 5);
    el.input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    s.other = 1;
    await tick();
    expect(el.input.value).toBe("hello");
    expect(document.activeElement).toBe(el.input);
    expect(el.input.selectionStart).toBe(5);
  });

  it("define() is a no-op when the name is already registered", () => {
    class A extends JodsElement {}
    class B extends JodsElement {}
    const name = uniqueName("je-def");
    define(name, A);
    expect(() => define(name, B)).not.toThrow();
    expect(customElements.get(name)).toBe(A);
  });

  it("closed shadow mode caches root via _root", () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      static shadow: ShadowRootInit = { mode: "closed" };
      store = s;
      declare span: HTMLElement;
      build(root: ParentNode) {
        expect(this.shadowRoot).toBeNull(); // closed — not on .shadowRoot
        expect(root).toBe(this._root);
        expect(this.root).toBe(root);
        this.span = document.createElement("span");
        root.append(this.span);
      }
      render() {
        this.span.textContent = String(s.n);
      }
    }
    define(uniqueName("je-closed"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.span.textContent).toBe("1");
    expect(el.root).toBe(el._root);
  });

  it("update() and attributeChangedCallback schedule a re-render", async () => {
    const s = store({ label: "a" });
    class El extends JodsElement {
      static observedAttributes = ["label"];
      store = s;
      get label() {
        return this.getAttribute("label") || "";
      }
      set label(v: string) {
        this.setAttribute("label", v);
      }
      render() {
        this.textContent = `${s.label}:${this.label}`;
      }
    }
    define(uniqueName("je-attr"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("a:");
    el.setAttribute("label", "x");
    await tick();
    expect(el.textContent).toBe("a:x");
    el.label = "y"; // setter → attributeChangedCallback → update()
    await tick();
    expect(el.textContent).toBe("a:y");
    s.label = "b";
    await tick();
    expect(el.textContent).toBe("b:y");
  });

  it("throwing render is caught; later updates still work", async () => {
    const s = store({ n: 0, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        if (s.boom) throw new Error("boom");
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("je-throw"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(err).toHaveBeenCalled();
    s.boom = false;
    s.n = 3;
    await tick();
    expect(el.textContent).toBe("3");
    err.mockRestore();
  });

  it("spin cap stops a render that keeps writing a store it reads", async () => {
    // Mutations during the *initial* sync subscribe callback are suppressed
    // (subscriber busy). Kick a scheduled paint, then loop from there.
    const s = store({ n: 0 });
    let paints = 0;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        void s.n; // track
        if (paints >= 2) s.n++; // loop only on scheduled paints
      }
    }
    define(uniqueName("je-spin"), El);
    document.body.appendChild(new El());
    expect(paints).toBe(1);
    s.n = 1; // schedule paint #2, which then keeps writing
    for (let i = 0; i < 20; i++) await tick();
    expect(paints).toBeLessThanOrEqual(9); // #1 sync + up to 8 scheduled
    expect(paints).toBeGreaterThan(2);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("child JodsElement created in build() connects without breaking the parent", async () => {
    const s = store({ n: 1 });
    class Child extends JodsElement {
      store = s;
      render() {
        this.textContent = `c:${s.n}`;
      }
    }
    define(uniqueName("je-child"), Child);
    class Parent extends JodsElement {
      store = s;
      declare child: InstanceType<typeof Child>;
      build(root: ParentNode) {
        this.child = new Child();
        root.append(this.child);
      }
      render() {
        this.setAttribute("data-n", String(s.n));
      }
    }
    define(uniqueName("je-parent"), Parent);
    const p = new Parent();
    document.body.appendChild(p);
    expect(p.child.textContent).toBe("c:1");
    s.n = 2;
    await tick();
    expect(p.getAttribute("data-n")).toBe("2");
    expect(p.child.textContent).toBe("c:2");
  });
});

describe("JodsElement static props", () => {
  type BadgeEl = JodsElement & {
    label: string;
    maxItems: number;
    disabled: boolean;
    user: { name: string } | null;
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

  it("observedAttributes is kebab-case of primitive static props keys", () => {
    const Badge = makeBadge();
    expect(Badge.observedAttributes.sort()).toEqual([
      "disabled",
      "label",
      "max-items",
    ]);
    // object / null defaults are not observed
    expect(Badge.observedAttributes).not.toContain("user");
  });

  it("returns [] when subclass has no static props", () => {
    class Bare extends JodsElement {}
    expect(Bare.observedAttributes).toEqual([]);
  });

  it("string / number / boolean / object props use defaults and typeof coercion", async () => {
    const Badge = makeBadge();
    define(uniqueName("props-defaults"), Badge);
    const el = new Badge() as BadgeEl & { renderCount: number };
    document.body.appendChild(el);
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

  it("camelCase props map to kebab-case attributes", async () => {
    const Badge = makeBadge();
    define(uniqueName("props-kebab"), Badge);
    const badge = new Badge() as BadgeEl;
    document.body.appendChild(badge);
    badge.setAttribute("max-items", "42");
    await tick();
    expect(badge.maxItems).toBe(42);
    expect(Badge.observedAttributes).toContain("max-items");
  });

  it("boolean uses HTML presence semantics", async () => {
    const Badge = makeBadge();
    const name = uniqueName("props-bool");
    define(name, Badge);
    document.body.innerHTML = `<${name} disabled></${name}>`;
    const el = document.body.firstElementChild as BadgeEl;
    expect(el.disabled).toBe(true);
    el.removeAttribute("disabled");
    await tick();
    expect(el.disabled).toBe(false);
    // empty string and any value still mean true (presence)
    el.setAttribute("disabled", "false");
    await tick();
    expect(el.disabled).toBe(true);
  });

  it("NaN number attribute falls back to the default", async () => {
    const Badge = makeBadge();
    define(uniqueName("props-nan"), Badge);
    const el = new Badge() as BadgeEl;
    document.body.appendChild(el);
    el.setAttribute("max-items", "nope");
    await tick();
    expect(el.maxItems).toBe(10);
    el.setAttribute("max-items", "7");
    await tick();
    expect(el.maxItems).toBe(7);
    el.removeAttribute("max-items");
    await tick();
    expect(el.maxItems).toBe(10);
  });

  it("property writes coalesce via microtask and Object.is skips no-ops", async () => {
    const Badge = makeBadge();
    define(uniqueName("props-coalesce"), Badge);
    const el = new Badge() as BadgeEl & { renderCount: number };
    document.body.appendChild(el);
    const afterConnect = el.renderCount;
    el.maxItems = 1;
    el.maxItems = 2;
    el.maxItems = 3;
    el.label = "a";
    el.label = "a"; // Object.is no-op
    await tick();
    expect(el.renderCount - afterConnect).toBe(1);
    expect(el.textContent).toBe("a|3|false|-");

    const before = el.renderCount;
    el.maxItems = 3; // no-op
    el.label = "a"; // no-op
    await tick();
    expect(el.renderCount).toBe(before);
  });

  it("object props are JS-only (not observed) and reactive on assignment", async () => {
    const Badge = makeBadge();
    define(uniqueName("props-obj"), Badge);
    const el = new Badge() as BadgeEl & { renderCount: number };
    document.body.appendChild(el);
    expect(Badge.observedAttributes).not.toContain("user");
    const after = el.renderCount;
    el.user = { name: "ada" };
    await tick();
    expect(el.renderCount).toBe(after + 1);
    expect(el.textContent).toBe("|10|false|ada");
    // setting a fake attribute must not touch the object prop
    el.setAttribute("user", "ignored");
    await tick();
    expect(el.user).toEqual({ name: "ada" });
  });

  it("rescues pre-upgrade own properties", async () => {
    const name = uniqueName("props-rescue");
    class Badge extends JodsElement {
      static props = { maxItems: 10, label: "" };
      declare maxItems: number;
      declare label: string;
      render() {
        this.textContent = `${this.label}:${this.maxItems}`;
      }
    }
    const el = document.createElement(name) as HTMLElement & {
      maxItems: number;
      label: string;
    };
    // Assigned before customElements.define upgrades the node
    el.maxItems = 99;
    el.label = "pre";
    expect(Object.prototype.hasOwnProperty.call(el, "maxItems")).toBe(true);
    customElements.define(name, Badge);
    document.body.appendChild(el);
    expect(el.maxItems).toBe(99);
    expect(el.label).toBe("pre");
    expect(el.textContent).toBe("pre:99");
    expect(Object.prototype.hasOwnProperty.call(el, "maxItems")).toBe(false);
  });

  it("works with native customElements.define (not only jods define)", async () => {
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
    expect(el.label).toBe("y");
    expect(el.count).toBe(5);
    expect(el.textContent).toBe("y:5");
    el.count = 8;
    await tick();
    expect(el.textContent).toBe("y:8");
  });

  it("subclass override of observedAttributes still gets accessors + update", async () => {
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
    // Override replaces auto list — "label" is not observed via attributes
    expect(El.observedAttributes).toEqual(["extra"]);
    define(uniqueName("props-override"), El);
    const el = new El();
    document.body.appendChild(el);
    el.label = "via-prop";
    el.setAttribute("extra", "e");
    await tick();
    expect(el.textContent).toBe("via-prop:e");
  });

  it("attributes present in HTML apply before first paint", () => {
    const name = uniqueName("props-html");
    class Badge extends JodsElement {
      static props = { label: "", maxItems: 10, disabled: false };
      declare label: string;
      declare maxItems: number;
      declare disabled: boolean;
      render() {
        this.textContent = `${this.label}|${this.maxItems}|${this.disabled}`;
      }
    }
    define(name, Badge);
    document.body.innerHTML = `<${name} label="L" max-items="2" disabled></${name}>`;
    const el = document.body.firstElementChild as JodsElement & {
      label: string;
      maxItems: number;
      disabled: boolean;
    };
    expect(el.textContent).toBe("L|2|true");
    expect(el.label).toBe("L");
    expect(el.maxItems).toBe(2);
    expect(el.disabled).toBe(true);
  });

  it("function / undefined prop defaults are JS-only reactive properties", async () => {
    class El extends JodsElement {
      static props = {
        onPing: undefined as (() => void) | undefined,
        meta: undefined as { n: number } | undefined,
      };
      declare onPing: (() => void) | undefined;
      declare meta: { n: number } | undefined;
      render() {
        this.textContent = `${typeof this.onPing}:${this.meta?.n ?? "-"}`;
      }
    }
    expect(El.observedAttributes).toEqual([]);
    define(uniqueName("props-fn"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("undefined:-");
    el.onPing = () => {};
    el.meta = { n: 1 };
    await tick();
    expect(el.textContent).toBe("function:1");
  });
});
