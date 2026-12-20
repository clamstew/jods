/**
 * Zero-config automatic store tracking for JodsElement (no store/stores).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { computed } from "../../computed";
import { json } from "../../json";
import { JodsElement, define, type JodsStoreLike } from "../../element";
import { html } from "../../html";
import { batch } from "../../batch/index";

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

describe("JodsElement zero-config auto-track", () => {
  it("single undeclared store: sync paint, mutation re-render, microtask coalesce, batch", async () => {
    const s = store({ count: 7, a: 0, b: 0 });
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = `${s.count}:${s.a}${s.b}`;
      }
    }
    define(uniqueName("at-single"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("7:00");
    expect(renders).toBe(1);

    s.count++;
    await tick();
    expect(el.textContent).toBe("8:00");
    expect(renders).toBe(2);

    s.a = 1;
    s.b = 2;
    s.count++;
    await tick();
    expect(el.textContent).toBe("9:12");
    expect(renders).toBe(3);

    batch(s, () => {
      s.a = 3;
      s.b = 4;
      s.count++;
    });
    await tick();
    expect(el.textContent).toBe("10:34");
    expect(renders).toBe(4);
  });

  it("multiple undeclared stores re-render from any write", async () => {
    const a = store({ n: 1 });
    const b = store({ n: 2 });
    const c = store({ n: 3 });
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = `${a.n} ${b.n} ${c.n}`;
      }
    }
    define(uniqueName("at-multi"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1 2 3");
    expect(renders).toBe(1);

    a.n = 10;
    b.n = 20;
    c.n = 30;
    await tick();
    expect(el.textContent).toBe("10 20 30");
    expect(renders).toBe(2);
  });

  it("nested object + array push/splice + delete re-render", async () => {
    const s = store({
      user: { name: "Ada" },
      items: ["a", "b"] as string[],
      extra: 1 as number | undefined,
    });
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = `${s.user.name}|${s.items.join(",")}|${s.extra}`;
      }
    }
    define(uniqueName("at-nested"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("Ada|a,b|1");
    expect(renders).toBe(1);

    s.user.name = "Grace";
    await tick();
    expect(el.textContent).toBe("Grace|a,b|1");
    expect(renders).toBe(2);

    s.items.push("c");
    await tick();
    expect(el.textContent).toBe("Grace|a,b,c|1");
    expect(renders).toBe(3);

    s.items.splice(0, 1);
    await tick();
    expect(el.textContent).toBe("Grace|b,c|1");
    expect(renders).toBe(4);

    delete s.extra;
    await tick();
    expect(el.textContent).toBe("Grace|b,c|undefined");
    expect(renders).toBe(5);
  });

  it("computed on store and standalone computed", async () => {
    const s = store({
      first: "A",
      last: "B",
      full: computed(function (this: { first: string; last: string }) {
        return `${this.first} ${this.last}`;
      }),
    });
    const double = computed(() => s.first.length * 2);
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = `${s.full}|${double()}`;
      }
    }
    define(uniqueName("at-computed"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("A B|2");
    expect(renders).toBe(1);

    s.first = "Ada";
    await tick();
    expect(el.textContent).toBe("Ada B|6");
    expect(renders).toBe(2);

    s.last = "Lovelace";
    await tick();
    expect(el.textContent).toBe("Ada Lovelace|6");
    expect(renders).toBe(3);
  });

  it("conditional branch stops tracking the untouched store", async () => {
    const ui = store({ open: false });
    const cart = store({ items: 0 });
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = ui.open ? `cart:${cart.items}` : "closed";
      }
    }
    define(uniqueName("at-cond"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("closed");
    expect(renders).toBe(1);

    cart.items = 5;
    await tick();
    expect(renders).toBe(1);
    expect(el.textContent).toBe("closed");

    ui.open = true;
    await tick();
    expect(el.textContent).toBe("cart:5");
    const afterOpen = renders;

    cart.items = 9;
    await tick();
    expect(renders).toBeGreaterThan(afterOpen);
    expect(el.textContent).toBe("cart:9");

    ui.open = false;
    await tick();
    expect(el.textContent).toBe("closed");
    const afterClose = renders;

    cart.items = 99;
    await tick();
    expect(renders).toBe(afterClose);
    expect(el.textContent).toBe("closed");
  });

  it("store via static props and dynamic swap", async () => {
    const a = store({ label: "A" });
    const b = store({ label: "B" });
    let renders = 0;
    class El extends JodsElement {
      static props = { item: null as null | typeof a };
      declare item: typeof a | null;
      render() {
        renders++;
        this.textContent = this.item ? this.item.label : "-";
      }
    }
    define(uniqueName("at-prop"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("-");
    expect(renders).toBe(1);

    el.item = a;
    await tick();
    expect(el.textContent).toBe("A");
    const afterA = renders;

    a.label = "A2";
    await tick();
    expect(el.textContent).toBe("A2");
    expect(renders).toBeGreaterThan(afterA);

    el.item = b;
    await tick();
    expect(el.textContent).toBe("B");
    const afterSwap = renders;

    a.label = "A3";
    await tick();
    expect(renders).toBe(afterSwap);
    expect(el.textContent).toBe("B");

    b.label = "B2";
    await tick();
    expect(el.textContent).toBe("B2");
    expect(renders).toBeGreaterThan(afterSwap);
  });

  it("disconnect cleanup and reconnect re-tracks fresh state", async () => {
    const s = store({ n: 1 });
    let renders = 0;
    class El extends JodsElement {
      render() {
        renders++;
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("at-disc"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    expect(renders).toBe(1);

    el.remove();
    const afterDisc = renders;
    s.n = 2;
    await tick();
    expect(renders).toBe(afterDisc);
    expect(el.textContent).toBe("1");

    document.body.appendChild(el);
    expect(el.textContent).toBe("2");
    expect(renders).toBe(afterDisc + 1);

    s.n = 3;
    await tick();
    expect(el.textContent).toBe("3");
  });

  it("throw after reading a key keeps that key reactive", async () => {
    const s = store({ n: 0, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      render() {
        void s.boom;
        if (s.boom) throw new Error("boom");
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("at-throw-keep"), El);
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

  it("throw before reading any store key does not auto-recover on store writes", async () => {
    const s = store({ n: 0 });
    let shouldThrow = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      render() {
        if (shouldThrow) throw new Error("boom-before-read");
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("at-throw-none"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(err).toHaveBeenCalled();

    shouldThrow = false;
    s.n = 1;
    await tick();
    // No key was tracked — store writes alone cannot schedule a paint.
    expect(el.textContent).toBe("");

    el.update();
    await tick();
    expect(el.textContent).toBe("1");
    err.mockRestore();
  });

  it("write during render schedules follow-up paint (spin-safe)", async () => {
    const s = store({ n: 0, bump: false });
    class El extends JodsElement {
      render() {
        this.textContent = String(s.n);
        if (s.bump) {
          s.bump = false;
          s.n = 42;
        }
      }
    }
    define(uniqueName("at-mid-write"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("0");

    s.bump = true;
    await tick();
    await tick();
    expect(el.textContent).toBe("42");
  });

  it("works with jods/html tagged template return value", async () => {
    const s = store({ count: 3 });
    class El extends JodsElement {
      render() {
        return html`<b>${s.count}</b>`;
      }
    }
    define(uniqueName("at-html"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("3");

    s.count = 9;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("9");
  });

  it("mixes explicit custom JodsStoreLike with undeclared jods store reads", async () => {
    const jods = store({ n: 1 });
    let customN = 0;
    const listeners = new Set<() => void>();
    const custom: JodsStoreLike = {
      subscribe(fn) {
        const cb = () => fn();
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    };
    let renders = 0;
    class El extends JodsElement {
      store = custom;
      render() {
        renders++;
        this.textContent = `c${customN}|j${jods.n}`;
      }
    }
    define(uniqueName("at-mix"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("c0|j1");
    expect(renders).toBe(1);

    customN = 5;
    for (const l of listeners) l();
    await tick();
    expect(el.textContent).toBe("c5|j1");
    expect(renders).toBe(2);

    jods.n = 9;
    await tick();
    expect(el.textContent).toBe("c5|j9");
    expect(renders).toBe(3);
  });

  it("explicit store = a still auto-tracks undeclared b via foreign transfer", async () => {
    const a = store({ n: 1 });
    const b = store({ n: 2 });
    let renders = 0;
    class El extends JodsElement {
      store = a;
      render() {
        renders++;
        this.textContent = `${a.n}+${b.n}`;
      }
    }
    define(uniqueName("at-foreign"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1+2");
    expect(renders).toBe(1);

    b.n = 8;
    await tick();
    expect(el.textContent).toBe("1+8");
    expect(renders).toBe(2);

    a.n = 3;
    await tick();
    expect(el.textContent).toBe("3+8");
    expect(renders).toBe(3);
  });

  describe("caveats", () => {
    it("reading a not-yet-existing key on an undeclared store does not subscribe", async () => {
      const s = store({} as { ghost?: number });
      let renders = 0;
      class El extends JodsElement {
        render() {
          renders++;
          this.textContent = String(s.ghost ?? "-");
        }
      }
      define(uniqueName("at-miss"), El);
      const el = new El();
      document.body.appendChild(el);
      expect(el.textContent).toBe("-");
      expect(renders).toBe(1);

      (s as any).ghost = 1;
      await tick();
      // Missing-key reads do not allocate a signal — no auto re-render.
      expect(renders).toBe(1);
      expect(el.textContent).toBe("-");

      el.update();
      await tick();
      expect(el.textContent).toBe("1");
    });

    it("json(store) on an undeclared store does not auto-subscribe", async () => {
      const s = store({ a: 1, b: 2 });
      let renders = 0;
      class El extends JodsElement {
        render() {
          renders++;
          this.textContent = JSON.stringify(json(s));
        }
      }
      define(uniqueName("at-json"), El);
      const el = new El();
      document.body.appendChild(el);
      expect(el.textContent).toBe('{"a":1,"b":2}');
      expect(renders).toBe(1);

      s.a = 9;
      await tick();
      expect(renders).toBe(1);
      expect(el.textContent).toBe('{"a":1,"b":2}');
    });

    it("getState() on an undeclared store does not auto-subscribe", async () => {
      const s = store({ a: 1, b: 2 });
      let renders = 0;
      class El extends JodsElement {
        render() {
          renders++;
          this.textContent = JSON.stringify(s.getState());
        }
      }
      define(uniqueName("at-getstate"), El);
      const el = new El();
      document.body.appendChild(el);
      expect(el.textContent).toBe('{"a":1,"b":2}');
      expect(renders).toBe(1);

      s.b = 7;
      await tick();
      expect(renders).toBe(1);
      expect(el.textContent).toBe('{"a":1,"b":2}');
    });
  });
});
