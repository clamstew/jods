/**
 * Web Components pattern + `jods/element` helper tests (issue #81 + follow-up).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { computed } from "../../computed";
import { json } from "../../json";
import { JodsElement, define } from "../../element";
import { STORE_CTX } from "../../core/store/store-meta";
import { batch } from "../../batch/index";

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
    customElements.define(uniqueName("plain-init"), C);
    const el = new C();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("7");
  });

  it("re-renders on mutation", async () => {
    const s = store({ count: 0 });
    const C = makePlainCounter(s);
    customElements.define(uniqueName("plain-mut"), C);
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
    customElements.define(uniqueName("plain-fg"), El);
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
    customElements.define(uniqueName("plain-batch"), El);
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
    customElements.define(uniqueName("plain-life"), C);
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
    Counter.define(uniqueName("je-init"));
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
    Counter.define(uniqueName("je-mut"));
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
    El.define(uniqueName("je-build-once"));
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
    El.define(uniqueName("je-nobuild"));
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
    Light.define(uniqueName("je-root-l"));
    Shadowed.define(uniqueName("je-root-s"));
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
    El.define(uniqueName("je-shadow-once"));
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
    Counter.define(uniqueName("je-shadow-evt"));
    const el = new Counter();
    document.body.appendChild(el);
    expect(el.shadowRoot).toBeTruthy();
    el.shadowRoot!.querySelector("button")!.click();
    await tick();
    expect(el.b.textContent).toBe("1");
  });

  it("a burst of mutations including count++ renders once when batched", async () => {
    const s = store({ count: 0, a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.count}:${s.a}${s.b}`;
      }
    }
    El.define(uniqueName("je-burst"));
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    // Same-turn writes coalesce through update(); batch also yields one paint.
    batch(s, () => {
      s.a = 1;
      s.b = 2;
      s.count++;
    });
    await tick();
    expect(renders).toBe(2);
    expect(document.body.firstElementChild!.textContent).toBe("1:12");
  });

  it("does not drop later writes in the same turn (unbatched burst)", async () => {
    const s = store({ count: 0, a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.a}:${s.b}${s.count}`;
      }
    }
    El.define(uniqueName("je-burst-sync"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("0:00");
    expect(renders).toBe(1);
    s.a = 1;
    s.b = 2;
    s.count++;
    await tick();
    expect(el.textContent).toBe("1:21");
    // Same-turn writes coalesce to one paint via update() microtask.
    expect(renders).toBe(2);
  });

  it("does not drop same-turn writes across several stores", async () => {
    const a = store({ n: 1 });
    const b = store({ n: 1 });
    const c = store({ n: 1 });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b, c];
      render() {
        renders++;
        this.textContent = `${a.n} ${b.n} ${c.n}`;
      }
    }
    El.define(uniqueName("je-multi-burst"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1 1 1");
    expect(renders).toBe(1); // single connect paint
    a.n = 2;
    b.n = 3;
    c.n = 4;
    await tick();
    expect(el.textContent).toBe("2 3 4");
    expect(renders).toBe(2); // one coalesced paint for the burst
  });

  it("re-tracks conditional reads inside render (one store)", async () => {
    const b = store({ show: false, secret: "v1" });
    let renders = 0;
    class El extends JodsElement {
      store = b;
      render() {
        renders++;
        this.textContent = b.show ? b.secret : "-";
      }
    }
    El.define(uniqueName("je-cond-1"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("-");
    expect(renders).toBe(1);

    b.show = true;
    await tick();
    expect(el.textContent).toBe("v1");
    const afterShow = renders;

    b.secret = "v2";
    await tick();
    expect(renders).toBeGreaterThan(afterShow);
    expect(el.textContent).toBe("v2");
  });

  it("re-tracks conditional reads with two stores", async () => {
    const a = store({ n: 0 });
    const b = store({ show: false, secret: "v1" });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        renders++;
        this.textContent = `${a.n}:${b.show ? b.secret : "-"}`;
      }
    }
    El.define(uniqueName("je-cond-2"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("0:-");

    b.show = true;
    await tick();
    expect(el.textContent).toBe("0:v1");
    const afterShow = renders;

    b.secret = "v2";
    await tick();
    expect(renders).toBeGreaterThan(afterShow);
    expect(el.textContent).toBe("0:v2");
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
    El.define(uniqueName("je-fg"));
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
    El.define(uniqueName("je-nest"));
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
    El.define(uniqueName("je-arr"));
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
    El.define(uniqueName("je-comp"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("4");
    s.count = 5;
    await tick();
    expect(el.textContent).toBe("10");
  });

  it("batch(store, fn) gives one render", async () => {
    const s = store({ a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.a}${s.b}`;
      }
    }
    El.define(uniqueName("je-sbatch"));
    document.body.appendChild(new El());
    batch(s, () => {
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
    El.define(uniqueName("je-life"));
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

  it("cleans store subscriptions when render() removes the element", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ b: 2 });
    class El extends JodsElement {
      stores = [s1, s2];
      render() {
        void s1.a;
        void s2.b;
        this.remove();
      }
    }
    El.define(uniqueName("je-self-rm"));
    document.body.appendChild(new El());

    for (const s of [s1, s2]) {
      const sc = (s as any)[STORE_CTX];
      expect(sc.active.size).toBe(0);
      expect(sc.globals.size).toBe(0);
      expect(sc.cbs.size).toBe(0);
      expect(sc.sd.size).toBe(0);
      for (const signal of sc.signals.values()) {
        expect((signal[0] as any).subscribers?.size ?? 0).toBe(0);
      }
    }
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
    El.define(uniqueName("je-move"));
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
    El.define(uniqueName("je-dbl"));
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
    El.define(uniqueName("je-hooks"));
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
    Counter.define(uniqueName("je-share-c"));
    Summary.define(uniqueName("je-share-s"));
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
    El.define(uniqueName("je-multi"));
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1); // single initial paint across all bound stores
    const after = renders;
    a.n = 1;
    b.n = 2;
    await tick();
    expect(renders - after).toBe(1); // same-turn writes coalesce to one paint
    expect(el.textContent).toBe("1/2");
  });

  it("several stores: one connect paint, fine-grained per store, reconnect", async () => {
    const a = store({ n: 0, other: 0 });
    const b = store({ n: 0, other: 0 });
    const c = store({ n: 0, other: 0 });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b, c];
      render() {
        renders++;
        this.textContent = `${a.n}/${b.n}/${c.n}`;
      }
    }
    El.define(uniqueName("je-multi-fg"));
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);

    // Unread keys on every store must not repaint
    let after = renders;
    a.other = 1;
    await tick();
    expect(renders).toBe(after);
    b.other = 1;
    await tick();
    expect(renders).toBe(after);
    c.other = 1;
    await tick();
    expect(renders).toBe(after);

    // Read keys on each store must update
    a.n = 1;
    await tick();
    expect(renders).toBe(after + 1);
    expect(el.textContent).toBe("1/0/0");
    after = renders;
    b.n = 2;
    await tick();
    expect(renders).toBe(after + 1);
    expect(el.textContent).toBe("1/2/0");
    after = renders;
    c.n = 3;
    await tick();
    expect(renders).toBe(after + 1);
    expect(el.textContent).toBe("1/2/3");

    // Disconnect / reconnect
    after = renders;
    el.remove();
    a.n = 9;
    b.n = 9;
    await tick();
    expect(renders).toBe(after);
    document.body.appendChild(el);
    expect(renders).toBe(after + 1);
    expect(el.textContent).toBe("9/9/3");
    after = renders;
    b.other = 2;
    await tick();
    expect(renders).toBe(after);
    b.n = 4;
    await tick();
    expect(renders).toBe(after + 1);
    expect(el.textContent).toBe("9/4/3");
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
    Counter.define(uniqueName("je-evt"));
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
    Form.define(uniqueName("je-input"));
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
    El.define(uniqueName("je-closed"));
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
    El.define(uniqueName("je-attr"));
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
    El.define(uniqueName("je-throw"));
    const el = new El();
    document.body.appendChild(el);
    expect(err).toHaveBeenCalled();
    s.boom = false;
    await tick();
    s.n = 3;
    await tick();
    expect(el.textContent).toBe("3");
    err.mockRestore();
  });

  it("render that clamps a store write shows the clamped value", async () => {
    const s = store({ n: 0 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.n);
        if (s.n > 10) s.n = 10;
      }
    }
    El.define(uniqueName("je-clamp"));
    const el = new El();
    document.body.appendChild(el);
    s.n = 20;
    await tick();
    expect(s.n).toBe(10);
    expect(el.textContent).toBe("10");
  });

  it("first paint that writes its store runs once", async () => {
    const s = store({ log: [] as string[] });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        s.log.push("x");
      }
    }
    El.define(uniqueName("je-first-push"));
    document.body.appendChild(new El());
    await tick();
    await tick();
    expect([...s.log]).toEqual(["x"]);
    expect(paints).toBe(1);
  });

  it("first paint that increments its store stops after one write", async () => {
    const s = store({ n: 0 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        if (s.n < 3) s.n = s.n + 1;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-first-inc"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    await tick();
    expect(s.n).toBe(1);
    expect(paints).toBe(1);
    expect(el.textContent).toBe("1");
  });

  it("connect paint that writes an observed attribute paints once", async () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      static observedAttributes = ["data-n"];
      store = s;
      render() {
        paints++;
        this.setAttribute("data-n", String(s.n));
      }
    }
    El.define(uniqueName("je-connect-attr"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    await tick();
    expect(paints).toBe(1);
    expect(el.getAttribute("data-n")).toBe("1");
  });

  it("connect paint that calls update() paints once", async () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.n);
        this.update();
      }
    }
    El.define(uniqueName("je-connect-upd"));
    document.body.appendChild(new El());
    await tick();
    await tick();
    expect(paints).toBe(1);
  });

  it("connect paint that calls update() once still paints once", async () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.n);
        if (paints === 1) this.update();
      }
    }
    El.define(uniqueName("je-connect-upd-once"));
    document.body.appendChild(new El());
    await tick();
    await tick();
    expect(paints).toBe(1);
  });

  it("later paint writes a newly read key once and follows up once", async () => {
    const s = store({ status: "idle", log: [] as string[] });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        if (s.status === "done") s.log.push("done");
      }
    }
    El.define(uniqueName("je-later-push"));
    document.body.appendChild(new El());
    await tick();
    expect(paints).toBe(1);
    s.status = "done";
    await tick();
    await tick();
    expect([...s.log]).toEqual(["done", "done"]);
    expect(paints).toBe(3);
  });

  it("later render increment follows up once and can settle at 3", async () => {
    const s = store({ go: false, count: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        if (s.go && s.count < 3) s.count++;
        this.textContent = String(s.count);
      }
    }
    El.define(uniqueName("je-converge"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    expect(s.count).toBe(1);
    expect(paints).toBe(1);
    s.go = true;
    for (let i = 0; i < 8; i++) await tick();
    expect(s.count).toBe(3);
    expect(el.textContent).toBe("3");
    expect(paints).toBe(3);
  });

  it("multi-store getState does not leave undefined in globals", async () => {
    const a = store({ n: 1, extra: 0 });
    const b = store({ m: 2 });
    let paints = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        paints++;
        const snap = a.getState();
        this.textContent = `${snap.n}:${b.m}`;
      }
    }
    El.define(uniqueName("je-gs-multi"));
    const el = new El();
    document.body.appendChild(el);
    const ga = (a as any)[STORE_CTX].globals as Set<unknown>;
    const gb = (b as any)[STORE_CTX].globals as Set<unknown>;
    expect(ga.has(undefined)).toBe(false);
    expect(gb.has(undefined)).toBe(false);
    expect(ga.size).toBe(1);
    a.extra = 1;
    await tick();
    expect(paints).toBe(2);
    expect(el.textContent).toBe("1:2");
    el.remove();
    expect(ga.size).toBe(0);
    expect(gb.size).toBe(0);
    expect(ga.has(undefined)).toBe(false);
  });

  it("connect write resets the spin counter", async () => {
    const s = store({ x: 0 });
    class El extends JodsElement {
      store = s;
      render() {
        void s.x;
        if (s.x === 0) s.x = 1;
      }
    }
    El.define(uniqueName("je-spin-reset"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    expect(s.x).toBe(1);
    expect(el._n).toBe(0);

    let paints = 0;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    el.render = () => {
      paints++;
      el.update();
    };
    el.update();
    for (let i = 0; i < 16; i++) await tick();
    expect(paints).toBe(8);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("async write between follow-up paints leaves the display matching the store", async () => {
    const s = store({ a: 0, n: 0 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = `${s.a}:${s.n}`;
        if (s.a === 1) {
          s.a = 2;
          queueMicrotask(() => {
            s.n = 20;
          });
        }
        if (s.n > 10) s.n = 10;
      }
    }
    El.define(uniqueName("je-async-clamp"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    s.a = 1;
    await tick();
    await tick();
    await tick();
    expect(s.n).toBe(10);
    expect(el.textContent).toBe("2:10");
  });

  it("gated paint restores the foreign wrapper, not the bare tracker", async () => {
    const s1 = store({ n: 0 });
    const s2 = store({ x: 1 });
    let allow = true;
    let paints = 0;
    class El extends JodsElement {
      store = s1;
      render() {
        paints++;
        if (!allow) {
          this.textContent = "gate";
          return;
        }
        void s1.n;
        this.textContent = String(s2.x);
      }
    }
    El.define(uniqueName("je-fw-restore"));
    const el = new El();
    document.body.appendChild(el);
    allow = false;
    s1.n = 1;
    await tick();
    expect(el.textContent).toBe("gate");

    const sig = (s2 as any)[STORE_CTX].signals.get("x");
    const subs = [...((sig[0] as any).subscribers || [])] as Array<{
      _j?: number;
      __fw?: unknown;
    }>;
    expect(subs).toHaveLength(1);
    expect(subs[0]._j ?? 0).toBe(0);
    expect(subs[0].__fw).toBeUndefined();

    const own = (s1 as any)[STORE_CTX];
    expect([...own.sd.values()][0].has("n")).toBe(true);
    const ownSig = own.signals.get("n");
    expect(
      [...((ownSig[0] as any).subscribers || [])].some(
        (cb: { _j?: number }) => cb._j
      )
    ).toBe(false);

    const beforeForeign = paints;
    s2.x = 2;
    await tick();
    expect(paints).toBe(beforeForeign + 1);
    expect(el.textContent).toBe("gate");

    allow = true;
    s1.n = 2;
    await tick();
    expect(el.textContent).toBe("2");

    el.remove();
    expect((sig[0] as any).subscribers?.size ?? 0).toBe(0);
  });

  it("gated paint restores a foreign computed tracker on the computed set", async () => {
    const s1 = store({ n: 0 });
    const s2 = store({ x: 1 }) as { x: number; dbl?: number } & ReturnType<
      typeof store
    >;
    const dbl = computed(() => s2.x * 2);
    s2.dbl = dbl as unknown as number;
    expect(s2.dbl).toBe(2);
    let allow = true;
    class El extends JodsElement {
      store = s1;
      render() {
        if (!allow) {
          this.textContent = "gate";
          return;
        }
        void s1.n;
        this.textContent = String(s2.dbl);
      }
    }
    El.define(uniqueName("je-fw-comp"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("2");
    allow = false;
    s1.n = 1;
    await tick();

    const csubs = [...((dbl as any).subscribers || [])] as Array<{
      _j?: number;
      __fw?: unknown;
    }>;
    expect(csubs).toHaveLength(1);
    expect(csubs[0]._j).toBe(1);
    expect(csubs[0].__fw).toBeTypeOf("function");

    allow = true;
    s1.n = 2;
    await tick();
    expect(el.textContent).toBe("2");
    s2.x = 3;
    await tick();
    expect(el.textContent).toBe("6");

    el.remove();
    expect((dbl as any).subscribers?.size ?? 0).toBe(0);
  });

  it("spin cap stops update()-scheduled render loops", async () => {
    let paints = 0;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class El extends JodsElement {
      render() {
        paints++;
        if (paints >= 2 && paints < 20) this.update();
      }
    }
    El.define(uniqueName("je-spin-upd"));
    const el = new El();
    document.body.appendChild(el);
    expect(paints).toBe(1);
    el.update();
    for (let i = 0; i < 20; i++) await tick();
    expect(paints).toBeLessThanOrEqual(10); // #1 connect + up to 8 spin + slack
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
    Child.define(uniqueName("je-child"));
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
    Parent.define(uniqueName("je-parent"));
    const p = new Parent();
    document.body.appendChild(p);
    expect(p.child.textContent).toBe("c:1");
    s.n = 2;
    await tick();
    expect(p.getAttribute("data-n")).toBe("2");
    expect(p.child.textContent).toBe("c:2");
  });

  it("child JodsElement mounted during parent render() does not crash the bag", async () => {
    const s = store({ n: 1, mount: false });
    class Child extends JodsElement {
      store = s;
      render() {
        this.textContent = `c:${s.n}`;
      }
    }
    Child.define(uniqueName("je-nest-child"));
    class Parent extends JodsElement {
      store = s;
      child: InstanceType<typeof Child> | null = null;
      render() {
        void s.mount;
        void s.n;
        if (s.mount && !this.child) {
          this.child = new Child();
          this.root.append(this.child);
        }
        this.setAttribute("data-n", String(s.n));
      }
    }
    Parent.define(uniqueName("je-nest-parent"));
    const p = new Parent();
    document.body.appendChild(p);
    expect(p.child).toBeNull();

    s.mount = true;
    await tick();
    expect(p.child).toBeTruthy();
    expect(p.child!.textContent).toBe("c:1");

    s.n = 2;
    await tick();
    expect(p.getAttribute("data-n")).toBe("2");
    expect(p.child!.textContent).toBe("c:2");
  });

  it("stops painting for keys from a previously visited branch", async () => {
    const s = store({ show: true, detail: "a", other: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        if (s.show) this.textContent = s.detail;
        else this.textContent = "hidden";
      }
    }
    El.define(uniqueName("je-branch"));
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);
    expect(el.textContent).toBe("a");

    s.detail = "b";
    await tick();
    expect(renders).toBe(2);
    expect(el.textContent).toBe("b");

    s.show = false;
    await tick();
    expect(renders).toBe(3);
    expect(el.textContent).toBe("hidden");

    const after = renders;
    s.detail = "c";
    await tick();
    expect(renders).toBe(after); // left the branch — detail must not repaint
    expect(el.textContent).toBe("hidden");

    s.other = 1;
    await tick();
    expect(renders).toBe(after); // never read
  });

  it("repaints when a warm/cached computed changes", async () => {
    const s = store({ count: 1 }) as {
      count: number;
      double?: number;
      subscribe: (fn: () => void) => () => void;
    } & ReturnType<typeof store>;
    s.double = computed(() => s.count * 2);
    // Warm the computed before the element connects (cached, not dirty).
    expect(s.double).toBe(2);
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.double);
      }
    }
    El.define(uniqueName("je-warm-comp"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("2");
    s.count = 4;
    await tick();
    expect(el.textContent).toBe("8");
  });

  it("element modulo computed + outer subscriber does not hang", async () => {
    const s = store({ n: 1 }) as {
      n: number;
      parity?: number;
      subscribe: (fn: () => void) => () => void;
    } & ReturnType<typeof store>;
    s.parity = computed(() => s.n % 2);
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.parity);
      }
    }
    El.define(uniqueName("je-parity-sub"));
    document.body.appendChild(new El());
    expect(document.body.lastElementChild!.textContent).toBe("1");

    let calls = 0;
    s.subscribe(() => {
      calls++;
      void s.parity;
    });
    s.n = 2;
    await tick();
    expect(calls).toBeGreaterThan(0);
    expect(document.body.lastElementChild!.textContent).toBe("0");
  });

  it("multi-store bag does not cross-register sibling trackers as foreign", async () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    let paints = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        paints++;
        this.textContent = `${a.n}:${b.n}`;
      }
    }
    El.define(uniqueName("je-sib"));
    document.body.appendChild(new El());
    expect(paints).toBe(1);
    a.n = 1;
    await tick();
    expect(paints).toBe(2);
    expect(document.body.lastElementChild!.textContent).toBe("1:0");
    const afterA = paints;
    // Writing b should paint once — not a cascade from corrupted foreign deps.
    b.n = 1;
    await tick();
    expect(paints).toBe(afterA + 1);
  });

  it("plain store.subscribe inside render is not hijacked by the bag", async () => {
    const s = store({ n: 0 });
    const other = store({ x: 0 });
    const seen: number[] = [];
    class El extends JodsElement {
      store = s;
      _unsub: (() => void) | null = null;
      render() {
        void s.n;
        this.textContent = String(s.n);
        if (!this._unsub) {
          this._unsub = other.subscribe(() => {
            seen.push(other.x);
          });
        }
      }
      ondisconnect() {
        this._unsub?.();
        this._unsub = null;
      }
    }
    El.define(uniqueName("je-nested-sub"));
    document.body.appendChild(new El());
    await tick();
    expect(seen.length).toBeGreaterThan(0); // initial subscribe call
    const base = seen.length;
    other.x = 1;
    await tick();
    expect(seen.length).toBe(base + 1);
    expect(seen[seen.length - 1]).toBe(1);
  });

  it("transient throw keeps keys read before the throw reactive", async () => {
    const s = store({ n: 0, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        void s.boom;
        if (s.boom) throw new Error("boom");
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-keep"));
    const el = new El();
    document.body.appendChild(el);
    expect(err).toHaveBeenCalled();
    s.boom = false;
    await tick();
    s.n = 7;
    await tick();
    expect(el.textContent).toBe("7");
    err.mockRestore();
  });

  it("write during render schedules a follow-up paint with the new value", async () => {
    const s = store({ n: 0, bump: false });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.n);
        if (s.bump) {
          s.bump = false;
          s.n = 42; // mid-paint write must not leave DOM stale
        }
      }
    }
    El.define(uniqueName("je-mid-write"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("0");
    s.bump = true;
    await tick();
    await tick();
    expect(el.textContent).toBe("42");
  });

  it("first paint that throws before reading any key recovers on later writes", async () => {
    const s = store({ n: 0, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        if (s.boom) throw new Error("boom-before-read");
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-first"));
    const el = new El();
    document.body.appendChild(el);
    expect(err).toHaveBeenCalled();
    s.boom = false;
    await tick();
    s.n = 1;
    await tick();
    expect(el.textContent).toBe("1");
    err.mockRestore();
  });

  it("repaints when a warm standalone computed changes", async () => {
    const s = store({ count: 1 });
    const double = computed(() => s.count * 2);
    expect(double()).toBe(2); // warm before connect
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(double());
      }
    }
    El.define(uniqueName("je-warm-standalone"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("2");
    s.count = 5;
    await tick();
    expect(el.textContent).toBe("10");
  });

  it("gated first paint with no store reads still repaints when the gate opens", async () => {
    const s = store({ count: 0 });
    let allowRead = false;
    class El extends JodsElement {
      store = s;
      render() {
        if (!allowRead) {
          this.textContent = "loading";
          return;
        }
        this.textContent = String(s.count);
      }
    }
    El.define(uniqueName("je-gate"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("loading");
    allowRead = true;
    s.count = 42;
    await tick();
    expect(el.textContent).toBe("42");
  });

  it("getState()-only render stays globally subscribed", async () => {
    const s = store({ count: 1, other: 0 });
    class El extends JodsElement {
      store = s;
      render() {
        const snap = s.getState();
        this.textContent = String(snap.count);
      }
    }
    El.define(uniqueName("je-getstate"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    s.count = 9;
    await tick();
    expect(el.textContent).toBe("9");
    s.other = 1;
    await tick();
    expect(el.textContent).toBe("9");
  });

  it("reads warm computed from another store (multi-store and single-store)", async () => {
    const s1 = store({ a: 1 });
    const s2 = store({
      dbl: computed(() => s1.a * 2),
    });
    expect(s2.dbl).toBe(2); // warm

    class Multi extends JodsElement {
      stores = [s1, s2];
      render() {
        this.textContent = String(s2.dbl);
      }
    }
    Multi.define(uniqueName("je-xcomp-multi"));
    const multi = new Multi();
    document.body.appendChild(multi);
    expect(multi.textContent).toBe("2");
    s1.a = 7;
    await tick();
    expect(multi.textContent).toBe("14");

    class Single extends JodsElement {
      store = s1;
      render() {
        this.textContent = String(s2.dbl);
      }
    }
    Single.define(uniqueName("je-xcomp-single"));
    const single = new Single();
    document.body.appendChild(single);
    expect(single.textContent).toBe("14");
    s1.a = 3;
    await tick();
    expect(single.textContent).toBe("6");
  });

  it("store notifications call an overridden update(), not _paint()", async () => {
    const s = store({ n: 0 });
    let updates = 0;
    let paints = 0;
    class El extends JodsElement {
      store = s;
      update() {
        updates++;
        super.update();
      }
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-upd-hook"));
    const el = new El();
    document.body.appendChild(el);
    expect(paints).toBe(1);
    expect(updates).toBe(0);
    s.n = 1;
    expect(updates).toBe(1);
    expect(paints).toBe(1);
    await tick();
    expect(paints).toBe(2);
    expect(el.textContent).toBe("1");
  });

  it("overridden update() with rAF still re-tracks conditional reads", async () => {
    const s = store({ show: false, secret: "v1" });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      update() {
        if (this._queued || !this._subs) return;
        this._queued = true;
        requestAnimationFrame(() => {
          if (!this._queued) return;
          this._queued = false;
          if (this._subs) this._paint();
        });
      }
      render() {
        paints++;
        if (s.show) this.textContent = s.secret;
        else this.textContent = "hidden";
      }
    }
    El.define(uniqueName("je-raf"));
    document.body.appendChild(new El());
    expect(paints).toBe(1);
    s.show = true;
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    expect(paints).toBe(2);
    expect(document.body.lastElementChild!.textContent).toBe("v1");
    const after = paints;
    s.secret = "v2";
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    expect(paints).toBe(after + 1);
    expect(document.body.lastElementChild!.textContent).toBe("v2");
  });

  it("documented rAF update recipe paints once on connect", async () => {
    // A few frames, however long they take on a busy machine.
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    const wait = async () => void (await frame(), await frame(), await frame());
    const recipe = {
      update(this: JodsElement) {
        if (this._queued || !this._subs) return;
        this._queued = true;
        requestAnimationFrame(() => {
          if (!this._queued) return;
          this._queued = false;
          if (this._subs) this._paint();
        });
      },
    };

    const attrStore = store({ n: 1 });
    let attrPaints = 0;
    class AttrEl extends JodsElement {
      static observedAttributes = ["data-n"];
      store = attrStore;
      update = recipe.update;
      render() {
        attrPaints++;
        this.setAttribute("data-n", String(attrStore.n));
        this.textContent = String(attrStore.n);
      }
    }
    AttrEl.define(uniqueName("je-raf-attr"));
    const attrEl = new AttrEl();
    document.body.appendChild(attrEl);
    await wait();
    expect(attrPaints).toBe(1);
    attrStore.n = 2;
    await wait();
    expect(attrEl.textContent).toBe("2");

    const onceStore = store({ n: 1 });
    let oncePaints = 0;
    class OnceEl extends JodsElement {
      store = onceStore;
      update = recipe.update;
      render() {
        oncePaints++;
        this.textContent = String(onceStore.n);
        if (oncePaints === 1) this.update();
      }
    }
    OnceEl.define(uniqueName("je-raf-once"));
    const onceEl = new OnceEl();
    document.body.appendChild(onceEl);
    await wait();
    expect(oncePaints).toBe(1);
    onceStore.n = 2;
    await wait();
    expect(onceEl.textContent).toBe("2");

    const alwaysStore = store({ n: 1 });
    let alwaysPaints = 0;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class AlwaysEl extends JodsElement {
      store = alwaysStore;
      update = recipe.update;
      render() {
        alwaysPaints++;
        this.textContent = String(alwaysStore.n);
        this.update();
      }
    }
    AlwaysEl.define(uniqueName("je-raf-always"));
    const alwaysEl = new AlwaysEl();
    document.body.appendChild(alwaysEl);
    await wait();
    expect(alwaysPaints).toBe(1);
    expect(warn).not.toHaveBeenCalled();
    alwaysStore.n = 2;
    for (let i = 0; i < 20 && alwaysPaints < 9; i++) await wait();
    expect(alwaysPaints).toBe(9);
    expect(alwaysEl.textContent).toBe("2");
    expect(warn).toHaveBeenCalled();
    expect(alwaysEl._n).toBe(0);
    warn.mockRestore();

    alwaysEl.remove();
    const warnAgain = vi.spyOn(console, "warn").mockImplementation(() => {});
    alwaysPaints = 0;
    document.body.appendChild(alwaysEl);
    await wait();
    expect(alwaysPaints).toBe(1);
    alwaysStore.n = 3;
    for (let i = 0; i < 20 && alwaysPaints < 9; i++) await wait();
    expect(alwaysPaints).toBe(9);
    expect(warnAgain).toHaveBeenCalled();
    warnAgain.mockRestore();
    alwaysEl.remove();
  });

  it("subscribe() throw does not call ondisconnect and still surfaces the error", () => {
    let disconnects = 0;
    let released = 0;
    const s = store({ n: 0 });
    const first = {
      subscribe(fn: () => void) {
        const stop = s.subscribe(fn);
        return () => {
          released++;
          stop();
        };
      },
    };
    const bad = {
      subscribe() {
        throw new Error("subscribe boom");
      },
    };
    class El extends JodsElement {
      stores = [first, bad];
      ondisconnect() {
        disconnects++;
        throw new Error("ondisconnect boom");
      }
      render() {
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-nodisconnect"));
    const el = new El();
    expect(() => el.connectedCallback()).toThrow("subscribe boom");
    expect(disconnects).toBe(0);
    expect(released).toBe(1);
    expect(el._subs).toBeNull();

    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(String(event.error?.message || event.message));
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    document.body.appendChild(el);
    window.removeEventListener("error", onError);
    expect(errors).toContain("subscribe boom");
    expect(errors).not.toContain("ondisconnect boom");
    expect(disconnects).toBe(0);
    expect(el._subs).toBeNull();
    s.n = 2;
    expect(el.textContent).toBe("0");

    const removeErrors: string[] = [];
    const onRemoveError = (event: ErrorEvent) => {
      removeErrors.push(String(event.error?.message || event.message));
      event.preventDefault();
    };
    window.addEventListener("error", onRemoveError);
    el.remove();
    window.removeEventListener("error", onRemoveError);
    expect(disconnects).toBe(1);
    expect(removeErrors).toContain("ondisconnect boom");
  });

  it("surfaces a later store subscribe() throw and unsubscribes", async () => {
    const s = store({ n: 0 });
    let paints = 0;
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(String(event.error?.message || event.message));
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    const bad = {
      subscribe() {
        throw new Error("subscribe boom");
      },
    };
    class El extends JodsElement {
      stores = [s, bad];
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-sub"));
    const el = new El();
    document.body.appendChild(el);
    window.removeEventListener("error", onError);
    expect(el.isConnected).toBe(true);
    expect(el.textContent).toBe("0");
    expect(paints).toBe(1);
    expect(errors).toContain("subscribe boom");
    expect(el._subs).toBeNull();
    s.n = 2;
    await tick();
    expect(el.textContent).toBe("0");
    expect(paints).toBe(1);
    el.remove();
  });

  it("surfaces subscribe() errors when the throwing store is first", () => {
    const s = store({ n: 0 });
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(String(event.error?.message || event.message));
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    const bad = {
      subscribe() {
        throw new Error("subscribe boom");
      },
    };
    class El extends JodsElement {
      stores = [bad, s];
      render() {
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-first"));
    const el = new El();
    expect(() => el.connectedCallback()).toThrow("subscribe boom");
    expect(el._subs).toBeNull();
    document.body.appendChild(el);
    window.removeEventListener("error", onError);
    expect(el.isConnected).toBe(true);
    expect(errors).toContain("subscribe boom");
    expect(el._subs).toBeNull();
    el.remove();
  });

  it("reconnects after a subscribe() throw", () => {
    let calls = 0;
    const s = store({ n: 1 });
    const flaky = {
      subscribe(fn: () => void) {
        calls++;
        if (calls === 1) throw new Error("subscribe boom");
        return s.subscribe(fn);
      },
    };
    class El extends JodsElement {
      store = flaky as any;
      render() {
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-throw-reconnect"));
    const el = new El();
    const onError = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener("error", onError);
    document.body.appendChild(el);
    expect(el._subs).toBeNull();
    el.remove();
    document.body.appendChild(el);
    window.removeEventListener("error", onError);
    expect(calls).toBe(2);
    expect(el.textContent).toBe("1");
    expect(el._subs?.length).toBe(1);
    el.remove();
  });

  it.each([1, true, "busy"] as const)(
    "store updates still paint when a subclass stores %j in _queued",
    async (queued) => {
      const s = store({ t: "hello" });
      let paints = 0;
      class El extends JodsElement {
        store = s;
        build() {
          (this as any)._queued = queued;
        }
        render() {
          paints++;
          this.textContent = s.t;
        }
      }
      El.define(uniqueName("je-queued-val"));
      const el = new El();
      document.body.appendChild(el);
      expect(el.textContent).toBe("hello");
      expect(paints).toBe(1);
      expect((el as any)._queued).toBe(queued);
      s.t = "world";
      await tick();
      expect(el.textContent).toBe("world");
      expect(paints).toBe(2);
      expect((el as any)._queued).toBe(queued);
    },
  );

  it("store updates still paint when a subclass stores a node in _queued", async () => {
    const s = store({ t: "hello" });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      span!: HTMLSpanElement;
      build(root: ParentNode) {
        this.span = document.createElement("span");
        (this as any)._queued = this.span;
        root.appendChild(this.span);
      }
      render() {
        paints++;
        this.span.textContent = s.t;
      }
    }
    El.define(uniqueName("je-queued-node"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("hello");
    expect(paints).toBe(1);
    s.t = "world";
    await tick();
    expect(el.textContent).toBe("world");
    expect(paints).toBe(2);
  });

  it("mounting inside store.subscribe keeps the child reactive without polluting outer", async () => {
    const s = store({ show: false, n: 1 });
    let outerCalls = 0;
    class Child extends JodsElement {
      store = s;
      render() {
        this.textContent = `n=${s.n}`;
      }
    }
    Child.define(uniqueName("je-mount-child"));
    let child: Child | null = null;
    s.subscribe(() => {
      outerCalls++;
      void s.show;
      if (s.show && !child) {
        child = new Child();
        document.body.appendChild(child);
      }
    });
    outerCalls = 0;
    s.show = true;
    expect(child!.textContent).toBe("n=1");
    const afterMount = outerCalls;
    s.n = 42;
    await tick();
    expect(child!.textContent).toBe("n=42");
    expect(outerCalls).toBe(afterMount); // outer must not track child's `n`
  });

  it("repaints when a warm cross-store sum computed changes via the peer store", async () => {
    const s2 = store({ b: 2 });
    const s1 = store({ a: 1 }) as {
      a: number;
      sum?: number;
      subscribe: (fn: () => void) => () => void;
    } & ReturnType<typeof store>;
    s1.sum = computed(() => s1.a + s2.b) as unknown as number;
    expect(s1.sum).toBe(3); // warm
    class El extends JodsElement {
      stores = [s1, s2];
      render() {
        this.textContent = String(s1.sum);
      }
    }
    El.define(uniqueName("je-xsum"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("3");
    s2.b = 10;
    await tick();
    expect(el.textContent).toBe("11");
  });

  it("getState() during render tracks the whole store", async () => {
    const s = store({ count: 1, other: 0 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        void s.getState();
        this.textContent = String(s.count);
      }
    }
    El.define(uniqueName("je-getstate-bag"));
    const el = new El();
    document.body.appendChild(el);
    expect(paints).toBe(1);
    s.other = 1;
    await tick();
    expect(paints).toBe(2);
    expect(el.textContent).toBe("1");
  });

  it("getState() after a mode switch keeps the element global", async () => {
    const s = store({ mode: "k", count: 1 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent =
          s.mode === "k" ? String(s.count) : String(s.getState().count);
      }
    }
    El.define(uniqueName("je-getstate-mode"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    s.mode = "g";
    await tick();
    expect(el.textContent).toBe("1");
    s.count = 8;
    await tick();
    expect(el.textContent).toBe("8");
  });

  it("in-check computed updates after delete and revive with undefined", async () => {
    const s = store({ a: 1 } as { a?: number });
    const label = computed(() => ("a" in s ? s.a : "missing"));
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(label());
      }
    }
    El.define(uniqueName("je-undef-revive"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    delete s.a;
    await tick();
    expect(el.textContent).toBe("missing");
    s.a = undefined;
    await tick();
    expect("a" in s).toBe(true);
    expect(el.textContent).toBe("undefined");
  });

  it("reconnect or move before a queued paint leaves the display matching the store", async () => {
    const make = (name: string) => {
      const s = store({ a: 0 });
      class El extends JodsElement {
        store = s;
        render() {
          this.textContent = String(s.a);
          if (s.a === 1) s.a = 2;
        }
      }
      El.define(uniqueName(name));
      return { s, el: new El() };
    };

    const readd = make("je-readd-write");
    document.body.appendChild(readd.el);
    await tick();
    readd.s.a = 1;
    readd.el.remove();
    document.body.appendChild(readd.el);
    await tick();
    await tick();
    expect(readd.s.a).toBe(2);
    expect(readd.el.textContent).toBe("2");

    const moved = make("je-move-write");
    const from = document.createElement("div");
    const to = document.createElement("div");
    document.body.append(from, to);
    from.appendChild(moved.el);
    await tick();
    moved.s.a = 1;
    to.appendChild(moved.el);
    await tick();
    await tick();
    expect(moved.s.a).toBe(2);
    expect(moved.el.textContent).toBe("2");
  });

  it.each(["_p", "_d", "_h", "_t"] as const)(
    "subclass field %s keeps its own value across paints",
    async (field) => {
      const s = store({ v: "hello" });
      class El extends JodsElement {
        store = s;
        build() {
          const span = document.createElement("span");
          (this as unknown as Record<string, HTMLSpanElement>)[field] = span;
          this.appendChild(span);
        }
        render() {
          (this as unknown as Record<string, HTMLSpanElement>)[
            field
          ].textContent = s.v;
        }
      }
      El.define(uniqueName(`je-field-${field.slice(1)}`));
      const el = new El();
      document.body.appendChild(el);
      const span = el.querySelector("span")!;
      expect(
        (el as unknown as Record<string, HTMLSpanElement>)[field]
      ).toBe(span);
      expect(span.textContent).toBe("hello");
      s.v = "world";
      await tick();
      expect(
        (el as unknown as Record<string, HTMLSpanElement>)[field]
      ).toBe(span);
      expect(span.textContent).toBe("world");
    }
  );

  it("_paint() renders before the element is connected", () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-paint-pre"));
    const el = new El();
    expect(() => el._paint()).not.toThrow();
    expect(paints).toBe(1);
    expect(el.textContent).toBe("1");
  });

  it("_paint() renders again after the element is removed", () => {
    const s = store({ n: 1 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-paint-removed"));
    const el = new El();
    document.body.appendChild(el);
    expect(paints).toBe(1);
    el.remove();
    expect(() => el._paint()).not.toThrow();
    expect(paints).toBe(2);
  });

  it("rAF update() can call _paint() after the element is removed", async () => {
    const s = store({ n: 1 });
    let paints = 0;
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error ?? event.message);
    };
    window.addEventListener("error", onError);
    class El extends JodsElement {
      store = s;
      update() {
        if (this._queued || !this._subs) return;
        this._queued = true;
        requestAnimationFrame(() => {
          this._paint();
        });
      }
      render() {
        paints++;
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("je-paint-raf"));
    const el = new El();
    document.body.appendChild(el);
    s.n = 2;
    el.remove();
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    window.removeEventListener("error", onError);
    expect(errors).toEqual([]);
    expect(paints).toBe(2);
    expect(el.textContent).toBe("2");
  });

  it("subclass method can call _paint() before connect", () => {
    const s = store({ n: 5 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.n);
      }
      paintNow() {
        this._paint();
      }
    }
    El.define(uniqueName("je-paint-method"));
    const el = new El();
    expect(() => el.paintNow()).not.toThrow();
    expect(el.textContent).toBe("5");
  });

  it("renders a custom store that calls its listener during subscribe", async () => {
    let val = 1;
    const listeners = new Set<() => void>();
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        fn();
        return () => listeners.delete(fn);
      },
      set(v: number) {
        val = v;
        for (const fn of listeners) fn();
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.textContent = String(val);
      }
    }
    El.define(uniqueName("je-custom-sync"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    customStore.set(2);
    await tick();
    expect(el.textContent).toBe("2");
    expect(listeners.size).toBe(1);
  });

  it("reconnects a custom store that calls its listener during subscribe", () => {
    let val = 1;
    const listeners = new Set<() => void>();
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        fn();
        return () => listeners.delete(fn);
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.textContent = String(val);
      }
    }
    El.define(uniqueName("je-custom-re"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    el.remove();
    expect(listeners.size).toBe(0);
    val = 3;
    document.body.appendChild(el);
    expect(el.textContent).toBe("3");
    expect(listeners.size).toBe(1);
  });

  it("drops the listener when subscribe removes the element, then reconnects cleanly", async () => {
    let val = 1;
    const listeners = new Set<() => void>();
    let first = true;
    let el: JodsElement;
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        fn();
        if (first) {
          first = false;
          el.remove();
        }
        return () => listeners.delete(fn);
      },
      set(v: number) {
        val = v;
        for (const fn of [...listeners]) fn();
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.textContent = String(val);
      }
    }
    El.define(uniqueName("je-custom-leak"));
    el = new El();
    document.body.appendChild(el);
    await tick();
    expect(el.isConnected).toBe(false);
    expect(listeners.size).toBe(0);

    val = 4;
    document.body.appendChild(el);
    await tick();
    expect(el.textContent).toBe("4");
    expect(listeners.size).toBe(1);

    customStore.set(5);
    await tick();
    expect(el.textContent).toBe("5");

    el.remove();
    await tick();
    expect(listeners.size).toBe(0);
  });

  it("keeps one listener per store after removal during the first store subscribe", async () => {
    const aListeners = new Set<() => void>();
    const bListeners = new Set<() => void>();
    let el: JodsElement;
    let removed = false;
    const a = {
      subscribe(fn: () => void) {
        aListeners.add(fn);
        fn();
        if (!removed) {
          removed = true;
          el.remove();
        }
        return () => aListeners.delete(fn);
      },
    };
    const b = {
      subscribe(fn: () => void) {
        bListeners.add(fn);
        fn();
        return () => bListeners.delete(fn);
      },
    };
    class El extends JodsElement {
      stores = [a, b];
      render() {
        this.textContent = "ab";
      }
    }
    El.define(uniqueName("je-custom-multi-leak"));
    el = new El();
    document.body.appendChild(el);
    await tick();
    expect(aListeners.size).toBe(0);
    expect(bListeners.size).toBe(0);

    document.body.appendChild(el);
    await tick();
    expect(el.textContent).toBe("ab");
    expect(aListeners.size).toBe(1);
    expect(bListeners.size).toBe(1);

    el.remove();
    await tick();
    expect(aListeners.size).toBe(0);
    expect(bListeners.size).toBe(0);
  });

  it("keeps a single listener when subscribe reconnects the element", async () => {
    const listeners = new Set<() => void>();
    let el: JodsElement;
    let calls = 0;
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        fn();
        calls++;
        if (calls === 1) {
          el.remove();
          document.body.appendChild(el);
        }
        return () => listeners.delete(fn);
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.textContent = "re";
      }
    }
    El.define(uniqueName("je-custom-reenter"));
    el = new El();
    document.body.appendChild(el);
    await tick();
    expect(el.isConnected).toBe(true);
    expect(el.textContent).toBe("re");
    expect(listeners.size).toBe(1);

    el.remove();
    await tick();
    expect(listeners.size).toBe(0);
  });

  it("drops the listener when the first render removes the element", async () => {
    const listeners = new Set<() => void>();
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.remove();
      }
    }
    El.define(uniqueName("je-custom-render-rm"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    expect(listeners.size).toBe(0);
  });

  it("custom store write during the first connect paint catches up", async () => {
    let val = 1;
    let paints = 0;
    const listeners = new Set<() => void>();
    const customStore = {
      subscribe(fn: () => void) {
        listeners.add(fn);
        fn();
        return () => listeners.delete(fn);
      },
      set(v: number) {
        val = v;
        for (const fn of listeners) fn();
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        paints++;
        this.textContent = String(val);
        if (val === 1) customStore.set(2);
      }
    }
    El.define(uniqueName("je-custom-connect-write"));
    const el = new El();
    document.body.appendChild(el);
    await tick();
    expect(val).toBe(2);
    expect(el.textContent).toBe("2");
    expect(paints).toBe(2);

    customStore.set(3);
    await tick();
    expect(el.textContent).toBe("3");
  });

  it("render that reads getState re-renders after an unrelated key write", async () => {
    const s = store({ a: 0, b: 0 });
    let paints = 0;
    class El extends JodsElement {
      store = s;
      render() {
        paints++;
        this.textContent = String(s.getState().b);
      }
    }
    El.define(uniqueName("je-getstate-main"));
    const el = new El();
    document.body.appendChild(el);
    expect(paints).toBe(1);
    s.b = 1;
    await tick();
    expect(paints).toBe(2);
    expect(el.textContent).toBe("1");
  });

  it("render that reads getState re-renders with stores = [s, other]", async () => {
    const s = store({ a: 0, b: 0 });
    const other = store({ n: 0 });
    let paints = 0;
    class El extends JodsElement {
      stores = [s, other];
      render() {
        paints++;
        this.textContent = String(s.getState().b);
      }
    }
    El.define(uniqueName("je-getstate-multi-main"));
    const el = new El();
    document.body.appendChild(el);
    const afterConnect = paints;
    s.b = 1;
    await tick();
    expect(paints).toBe(afterConnect + 1);
    expect(el.textContent).toBe("1");
  });

  it("render that reads a getState computed shows fresh JSON", async () => {
    const s = store({ a: 0, b: 0 });
    const snap = computed(() => JSON.stringify(s.getState()));
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = snap();
      }
    }
    El.define(uniqueName("je-getstate-computed"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe(JSON.stringify({ a: 0, b: 0 }));
    s.b = 1;
    await tick();
    expect(el.textContent).toBe(JSON.stringify({ a: 0, b: 1 }));
  });

  it("json() during render stays global when render also reads a live key", async () => {
    const s = store({ a: 1, b: 1 });
    const other = store({ x: 1, y: 1 });
    let paints = 0;
    class El extends JodsElement {
      stores = [s, other];
      render() {
        paints++;
        void s.a;
        void other.x;
        this.textContent = String(json(s).b);
      }
    }
    El.define(uniqueName("je-json-bag"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    s.b = 2;
    await tick();
    expect(el.textContent).toBe("2");
    const afterJsonStore = paints;
    other.y = 2;
    await tick();
    expect(paints).toBe(afterJsonStore);
    expect(el.textContent).toBe("2");
  });

  it("connect bag does not hijack a nested subscribe on another store", async () => {
    const inner = store({ n: 0 });
    let innerRuns = 0;
    const customStore = {
      subscribe(fn: () => void) {
        return inner.subscribe(() => {
          innerRuns++;
          fn();
        });
      },
    };
    class El extends JodsElement {
      store = customStore;
      render() {
        this.textContent = "ready";
      }
    }
    El.define(uniqueName("je-nested-sub"));
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("ready");
    expect(innerRuns).toBe(1);
    inner.n = 1;
    await tick();
    expect(innerRuns).toBe(2);
    expect(el.textContent).toBe("ready");
  });
});
