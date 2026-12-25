/**
 * Zero-config automatic store tracking for JodsElement (no store/stores).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { computed } from "../../computed";
import { json } from "../../json";
import { JodsElement, define, type JodsStoreLike } from "../../element";
import { html } from "../../html";
import { h } from "../../h";
import { batch } from "../../batch/index";
import { history } from "../../history";
import { sync } from "../../sync";
import { STORE_CTX } from "../../core/store/store-meta";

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
    expect(el.textContent).toBe("");

    el.update();
    await tick();
    expect(el.textContent).toBe("1");
    err.mockRestore();
  });

  it("throwing render restores tracking for a later sibling element", async () => {
    const boom = store({ n: 1 });
    const ok = store({ n: 2 });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class Bad extends JodsElement {
      render() {
        void boom.n;
        throw new Error("bad-render");
      }
    }
    class Good extends JodsElement {
      render() {
        this.textContent = String(ok.n);
      }
    }
    define(uniqueName("at-throw-bad"), Bad);
    define(uniqueName("at-throw-good"), Good);
    document.body.appendChild(new Bad());
    expect(err).toHaveBeenCalled();

    const good = new Good();
    document.body.appendChild(good);
    expect(good.textContent).toBe("2");
    ok.n = 9;
    await tick();
    expect(good.textContent).toBe("9");
    err.mockRestore();
  });

  it("nested auto-tracked parent and child keep independent subscriptions", async () => {
    const parentStore = store({ n: 1, mount: false });
    const childStore = store({ n: 10 });
    let parentRenders = 0;
    let childRenders = 0;
    class Child extends JodsElement {
      render() {
        childRenders++;
        this.textContent = `c:${childStore.n}`;
      }
    }
    class Parent extends JodsElement {
      child: InstanceType<typeof Child> | null = null;
      render() {
        parentRenders++;
        void parentStore.n;
        if (parentStore.mount && !this.child) {
          this.child = new Child();
          this.root.append(this.child);
        }
        this.setAttribute("data-n", String(parentStore.n));
      }
    }
    define(uniqueName("at-nest-child"), Child);
    define(uniqueName("at-nest-parent"), Parent);
    const p = new Parent();
    document.body.appendChild(p);
    expect(p.child).toBeNull();
    expect(parentRenders).toBe(1);

    parentStore.mount = true;
    await tick();
    expect(p.child).toBeTruthy();
    expect(p.child!.textContent).toBe("c:10");
    const afterMountParent = parentRenders;
    const afterMountChild = childRenders;

    childStore.n = 11;
    await tick();
    expect(p.child!.textContent).toBe("c:11");
    expect(childRenders).toBeGreaterThan(afterMountChild);
    expect(parentRenders).toBe(afterMountParent);
    expect(p.getAttribute("data-n")).toBe("1");

    parentStore.n = 2;
    await tick();
    expect(p.getAttribute("data-n")).toBe("2");
    expect(parentRenders).toBeGreaterThan(afterMountParent);
    expect(p.child!.textContent).toBe("c:11");
  });

  it("nested child throw does not corrupt parent auto-tracking", async () => {
    const parentStore = store({ n: 1, mount: true });
    const childStore = store({ n: 4, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class Child extends JodsElement {
      render() {
        void childStore.boom;
        if (childStore.boom) throw new Error("child-boom");
        this.textContent = `c:${childStore.n}`;
      }
    }
    class Parent extends JodsElement {
      child: InstanceType<typeof Child> | null = null;
      render() {
        void parentStore.n;
        if (parentStore.mount && !this.child) {
          this.child = new Child();
          this.root.append(this.child);
        }
        this.setAttribute("data-n", String(parentStore.n));
      }
    }
    define(uniqueName("at-throw-child"), Child);
    define(uniqueName("at-throw-parent"), Parent);
    const p = new Parent();
    document.body.appendChild(p);
    expect(err).toHaveBeenCalled();
    expect(p.getAttribute("data-n")).toBe("1");

    parentStore.n = 2;
    await tick();
    expect(p.getAttribute("data-n")).toBe("2");

    childStore.boom = false;
    await tick();
    childStore.n = 8;
    await tick();
    expect(p.child!.textContent).toBe("c:8");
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

  it("works with jods/h build and render", async () => {
    const s = store({ count: 4 });
    class El extends JodsElement {
      declare b: HTMLElement;
      build(root: ParentNode) {
        this.b = h("b");
        root.append(this.b);
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("at-h"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("4");

    s.count = 6;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("6");
  });

  it("works with plain jods/element DOM bindings", async () => {
    const s = store({ count: 5 });
    class El extends JodsElement {
      declare b: HTMLElement;
      build(root: ParentNode) {
        this.b = document.createElement("b");
        root.append(this.b);
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("at-plain"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.querySelector("b")!.textContent).toBe("5");

    s.count = 8;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("8");
  });

  it("explicit store still re-renders when a given render does not read it", async () => {
    const s = store({ n: 1 });
    let renders = 0;
    let readStore = false;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = readStore ? String(s.n) : "idle";
      }
    }
    define(uniqueName("at-explicit-unread"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("idle");
    expect(renders).toBe(1);

    s.n = 2;
    await tick();
    expect(renders).toBe(2);
    expect(el.textContent).toBe("idle");
  });

  it("explicit store coexists with auto-read without a double render", async () => {
    const s = store({ n: 1 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("at-explicit-one"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1");
    expect(renders).toBe(1);

    s.n = 2;
    await tick();
    expect(el.textContent).toBe("2");
    expect(renders).toBe(2);
  });

  it("explicit stores array coexists without a double render", async () => {
    const a = store({ n: 1 });
    const b = store({ n: 2 });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        renders++;
        this.textContent = `${a.n}/${b.n}`;
      }
    }
    define(uniqueName("at-explicit-many"), El);
    const el = new El();
    document.body.appendChild(el);
    expect(el.textContent).toBe("1/2");
    expect(renders).toBe(1);

    a.n = 3;
    b.n = 4;
    await tick();
    expect(el.textContent).toBe("3/4");
    expect(renders).toBe(2);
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

  it("explicit store = a still tracks undeclared b via foreign transfer", async () => {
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
    it("reading a not-yet-existing key on an undeclared store subscribes to it (#290)", async () => {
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
      expect(renders).toBe(2);
      expect(el.textContent).toBe("1");
    });
  });

  // Up to 4.8.0, the page did not follow these
  describe.each<[string, (s: any) => unknown]>([
    ["json(store)", (s) => json(s)],
    ["getState()", (s) => s.getState()],
  ])("%s in render()", (_, read) => {
    const mount = (stores: any[] | undefined, render: () => unknown) => {
      let renders = 0;
      class El extends JodsElement {
        stores = stores;
        render() {
          renders++;
          this.textContent = JSON.stringify(render());
        }
      }
      define(uniqueName("at-whole"), El);
      const el = new El();
      document.body.appendChild(el);
      return { el, renders: () => renders };
    };

    it.each([
      ["an undeclared store", false],
      ["a store that is not the declared one", true],
    ])("follows all of %s", async (_name, declared) => {
      const s = store<any>({ a: 1, deep: { n: 1 } });
      const mine = store({ m: 1 });
      const { el, renders } = mount(declared ? [mine] : undefined, () => read(s));
      expect(renders()).toBe(1);

      s.a = 2;
      s.deep.n = 2;
      await tick();
      expect(renders()).toBe(2);
      s.extra = 3;
      await tick();
      expect(el.textContent).toBe('{"a":2,"deep":{"n":2},"extra":3}');
      expect(renders()).toBe(3);

      // It reads nothing of this one. Declared, it still renders, as before
      mine.m++;
      await tick();
      expect(renders()).toBe(declared ? 4 : 3);

      const before = renders();
      el.remove();
      s.a = 4;
      await tick();
      expect(renders()).toBe(before);
      expect((s as any)[STORE_CTX].al.size).toBe(0); // al: allReaders
    });

    it("follows setState(), a batch, an undo and a delete", async () => {
      const s = store<any>({ a: 1, deep: { n: 1 } });
      const h = history(s);
      const { el, renders } = mount(undefined, () => read(s));
      const shows = async (value: unknown, count: number) => {
        await tick();
        expect(JSON.parse(el.textContent!)).toEqual(value);
        expect(renders()).toBe(count);
      };
      s.setState({ a: 2 });
      await shows({ a: 2, deep: { n: 1 } }, 2);
      batch(s, () => {
        s.deep.n = 2;
        s.setState({ a: 3 });
      });
      await shows({ a: 3, deep: { n: 2 } }, 3);
      h.undo();
      await shows({ a: 2, deep: { n: 1 } }, 4);
      delete s.a;
      await shows({ deep: { n: 1 } }, 5);
    });

    it("does not follow what onrender() or a child reads as a whole", async () => {
      const notes = store({ n: 0 });
      const app = store({ savedAt: 0 });
      let saves = 0;
      let connects = 0;
      class Child extends JodsElement {
        onconnect() {
          connects++;
          read(app);
          sync({ send() {}, onmessage: null, readyState: 1 } as any, app);
        }
      }
      const child = uniqueName("at-child");
      define(child, Child);
      class El extends JodsElement {
        kid = document.createElement(child);
        render() {
          void notes.n;
          return this.kid;
        }
        async onrender() {
          read(app);
          saves++;
          await tick();
          app.savedAt = saves; // a new value: it would save again, for ever
        }
      }
      define(uniqueName("at-save"), El);
      document.body.appendChild(new El());
      for (let i = 0; i < 5; i++) await tick();
      expect([saves, connects]).toEqual([1, 1]);
      notes.n++;
      for (let i = 0; i < 5; i++) await tick();
      expect(saves).toBe(2);
    });

    it("still follows the declared store when it shows a row that it kept", async () => {
      const s = store({ a: 1 });
      const mine = store({ rows: [{ n: 1 }] });
      const row = mine.rows[0];
      const { el } = mount([mine], () => [read(s), row.n]);
      mine.rows[0].n = 2;
      await tick();
      s.a = 2;
      mine.rows[0].n = 3;
      await tick();
      expect(el.textContent).toBe('[{"a":2},3]');
    });
  });
});
