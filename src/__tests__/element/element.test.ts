/**
 * Web Components pattern + `jods/element` helper tests (issue #81).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store, computed } from "../../core";
import { JodsElement, define } from "../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

/** Plain-class recipe from #84 — the documented zero-helper pattern. */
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
      if (this.stop) return; // connect without disconnect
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

describe("Web Components plain pattern (#84 recipe)", () => {
  it("1. initial render is synchronous", () => {
    const s = store({ count: 7 });
    const C = makePlainCounter(s);
    define(uniqueName("plain-init"), C);
    const el = new C();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("7");
  });

  it("2. re-renders on mutation", async () => {
    const s = store({ count: 0 });
    const C = makePlainCounter(s);
    define(uniqueName("plain-mut"), C);
    const el = new C();
    document.body.appendChild(el);
    s.count++;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("1");
  });

  it("3. reads the live store, not the snapshot arg (fine-grained)", async () => {
    const s = store({ a: 1, b: 1 });
    let renders = 0;
    class El extends HTMLElement {
      stop: (() => void) | null = null;
      queued = false;
      connectedCallback() {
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
        renders++;
        this.textContent = String(s.a); // live store — tracks only `a`
      }
    }
    define(uniqueName("plain-fg"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.b = 99;
    await tick();
    expect(renders).toBe(1); // unrelated key — no re-render
    s.a = 2;
    await tick();
    expect(renders).toBe(2);
  });

  it("8/10. sync mutations and count++ coalesce into one render", async () => {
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
        // Read every key so each mutation is tracked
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

    s.count++; // notifies twice on current core — coalescing hides it
    await tick();
    expect(renders).toBe(3);
    expect(document.body.firstElementChild!.textContent).toBe("1:123");
  });

  it("13/15. unsubscribes on disconnect; reconnect shows fresh state", async () => {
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
    expect(el.querySelector("b")!.textContent).toBe("0");

    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("5");
  });
});

describe("JodsElement helper (jods/element)", () => {
  it("1. initial render is synchronous", () => {
    const s = store({ count: 3 });
    class Counter extends JodsElement {
      store = s;
      onconnect() {
        if ((this as any).built) return;
        (this as any).built = true;
        this.innerHTML = `<b></b>`;
      }
      render() {
        this.querySelector("b")!.textContent = String(s.count);
      }
    }
    define(uniqueName("je-init"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("3");
  });

  it("2. re-renders on mutation", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      onconnect() {
        if ((this as any).built) return;
        (this as any).built = true;
        this.innerHTML = `<b></b>`;
      }
      render() {
        this.querySelector("b")!.textContent = String(s.count);
      }
    }
    define(uniqueName("je-mut"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    s.count = 9;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("9");
  });

  it("3. reads the live store, not the snapshot (fine-grained)", async () => {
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

  it("4. nested mutation updates", async () => {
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
    expect(el.textContent).toBe("a:false");
    s.user.name = "x";
    await tick();
    expect(el.textContent).toBe("x:false");
    s.items[0].done = true;
    await tick();
    expect(el.textContent).toBe("x:true");
  });

  it("5. array mutations update", async () => {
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
    s.items[0] = "c";
    await tick();
    expect(el.textContent).toBe("c");
  });

  it("6. computed values update", async () => {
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

  it("7. conditional reads render the right branch when the condition flips", async () => {
    const s = store({ on: false, a: 1, b: 2 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = s.on ? String(s.a) : String(s.b);
      }
    }
    define(uniqueName("je-cond"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("2");
    s.on = true;
    await tick();
    expect(el.textContent).toBe("1");
    // Note: store.subscribe only tracks deps on the initial call, so keys
    // first read after a condition flip are not auto-subscribed. Flipping
    // the condition itself is enough for this pattern test.
  });

  it("8. sync mutations coalesce into one render", async () => {
    const s = store({ a: 0, b: 0, c: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = `${s.a}${s.b}${s.c}`;
      }
    }
    define(uniqueName("je-sync"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.a = 1;
    s.b = 2;
    s.c = 3;
    await tick();
    expect(renders).toBe(2);
  });

  it("9. store.batch() gives one render", async () => {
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
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);
    s.batch(() => {
      s.a = 1;
      s.b = 2;
    });
    await tick();
    expect(renders).toBe(2);
    expect(el.textContent).toBe("12");
  });

  it("10. count++ gives one render (coalesces double notify)", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-pp"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);
    s.count++;
    await tick();
    expect(renders).toBe(2);
    expect(el.textContent).toBe("1");
  });

  it("11. render sees the final state, not intermediate values", async () => {
    const s = store({ n: 0 });
    const seen: number[] = [];
    class El extends JodsElement {
      store = s;
      render() {
        seen.push(s.n);
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("je-final"), El);
    document.body.appendChild(new El());
    s.n = 1;
    s.n = 2;
    s.n = 3;
    await tick();
    expect(seen).toEqual([0, 3]);
  });

  it("12. mutation during a scheduled render schedules one more (no infinite loop)", async () => {
    // Mutations during the *initial* sync subscribe callback are suppressed
    // (subscriber is marked busy). Exercise the microtask render path instead.
    const s = store({ n: 0, bumped: false });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.n);
        // After the first scheduled re-render, mutate once more
        if (renders === 2 && !s.bumped) {
          s.bumped = true;
          s.n = 99;
        }
      }
    }
    define(uniqueName("je-during"), El);
    document.body.appendChild(new El());
    expect(renders).toBe(1);
    s.n = 1; // schedules render #2, which mutates → schedules #3
    await tick();
    await tick();
    expect(renders).toBe(3);
    expect(document.body.firstElementChild!.textContent).toBe("99");
    await tick();
    expect(renders).toBe(3); // stable
  });

  it("13. unsubscribes on disconnect (no render after remove)", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-disc"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(renders).toBe(1);
    el.remove();
    s.count = 5;
    await tick();
    expect(renders).toBe(1);
    expect(el.textContent).toBe("0");
  });

  it("14. no leak: repeated connect/disconnect does not grow render counts", async () => {
    const s = store({ count: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-leak"), El);
    const el = new El();
    for (let i = 0; i < 5; i++) {
      document.body.appendChild(el);
      el.remove();
    }
    // 5 connects → 5 sync initial renders; no extras from prior subs
    expect(renders).toBe(5);
    s.count++;
    await tick();
    expect(renders).toBe(5); // detached — no subscriber left
  });

  it("15. reconnect resubscribes and shows fresh state sync", async () => {
    const s = store({ count: 0 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.count);
      }
    }
    define(uniqueName("je-recon"), El);
    const el = new El();
    document.body.appendChild(el);
    el.remove();
    s.count = 42;
    document.body.appendChild(el);
    expect(el.textContent).toBe("42");
  });

  it("16. moving a node ends up subscribed exactly once", async () => {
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
    b.appendChild(el); // disconnect then connect
    expect(renders).toBe(2); // one sync render on reconnect
    s.count = 1;
    await tick();
    expect(renders).toBe(3); // exactly one more — not duplicated
  });

  it("17. connect twice without disconnect does not double-subscribe", async () => {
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
    el.connectedCallback(); // manual second connect
    expect(renders).toBe(1);
    s.count = 1;
    await tick();
    expect(renders).toBe(2);
  });

  it("18. onconnect / ondisconnect do not clash with base wiring", () => {
    const s = store({ count: 0 });
    const calls: string[] = [];
    class El extends JodsElement {
      store = s;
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
    expect(calls).toEqual(["onconnect", "render"]);
    el.remove();
    expect(calls).toEqual(["onconnect", "render", "ondisconnect"]);
  });

  it("19. subclass should use onconnect (not override connectedCallback without super)", () => {
    const s = store({ count: 1 });
    class El extends JodsElement {
      store = s;
      onconnect() {
        this.innerHTML = `<span></span>`;
      }
      render() {
        this.querySelector("span")!.textContent = String(s.count);
      }
    }
    define(uniqueName("je-onconn"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.querySelector("span")!.textContent).toBe("1");
  });

  it("20. multiple elements share one store", async () => {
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

  it("21. one element, several stores — either change re-renders once per microtask", async () => {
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
    // Two stores → two sync initial subscribe callbacks → two renders while `first`
    expect(renders).toBe(2);
    const afterConnect = renders;
    a.n = 1;
    b.n = 2;
    await tick();
    expect(renders - afterConnect).toBe(1);
    expect(el.textContent).toBe("1/2");
  });

  it("22/23. events mutate the store; delegated listeners survive re-render", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      onconnect() {
        if ((this as any).built) return;
        (this as any).built = true;
        this.innerHTML = `<button data-inc>+</button><b></b>`;
        this.onclick = (e) => {
          const t = e.target as HTMLElement;
          if (t?.dataset?.inc !== undefined) s.count++;
        };
      }
      render() {
        // Replace children content but keep host listener
        this.querySelector("b")!.textContent = String(s.count);
      }
    }
    define(uniqueName("je-evt"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    el.querySelector("button")!.click();
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("1");
    // Listener still works after re-render
    el.querySelector("button")!.click();
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("2");
  });

  it("24. input state survives unrelated updates", async () => {
    const s = store({ draft: "hi", other: 0 });
    class Form extends JodsElement {
      store = s;
      onconnect() {
        if ((this as any).built) return;
        (this as any).built = true;
        this.innerHTML = `<input /><span></span>`;
        this.oninput = (e) => {
          s.draft = (e.target as HTMLInputElement).value;
        };
      }
      render() {
        const input = this.querySelector("input") as HTMLInputElement;
        if (input.value !== s.draft) input.value = s.draft;
        this.querySelector("span")!.textContent = String(s.other);
      }
    }
    define(uniqueName("je-input"), Form);
    const el = new Form();
    document.body.appendChild(el);
    const input = el.querySelector("input") as HTMLInputElement;
    input.focus();
    input.value = "hello";
    input.setSelectionRange(5, 5);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    s.other = 1;
    await tick();
    expect(input.value).toBe("hello");
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(5);
  });

  it("define() is a no-op when the name is already registered", () => {
    class A extends JodsElement {}
    class B extends JodsElement {}
    const name = uniqueName("je-def");
    define(name, A);
    expect(() => define(name, B)).not.toThrow();
    expect(customElements.get(name)).toBe(A);
  });
});
