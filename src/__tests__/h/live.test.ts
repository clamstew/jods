import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JodsElement } from "../../element";
import { getCurrentSubscriber } from "../../core/store/subscriber-bag";
import { h } from "../../h";
import { html } from "../../html";
import { batch } from "../../batch";
import { computed, store } from "../../index";

const tick = () => Promise.resolve();
let count = 0;
const tag = () => `x-live-${++count}`;

/** Mount an element whose render() is `render`. */
function mount(render: (this: JodsElement) => any, fields: object = {}) {
  class El extends JodsElement {
    render() {
      return render.call(this);
    }
  }
  El.define(tag());
  const el = Object.assign(new El(), fields);
  document.body.append(el);
  return el;
}

describe("jods/h live functions", () => {
  let error: any;
  let warn: any;
  beforeEach(() => {
    error = vi.spyOn(console, "error").mockImplementation(() => {});
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("runs render() once and changes only the live text", async () => {
    const s = store({ count: 0, other: 0 });
    const render = vi.fn(() => [
      h("button", { onclick: () => s.count++ }, "+"),
      h("b", null, "n: ", () => s.count),
    ]);
    const el = mount(render);
    const button = el.querySelector("button")!;
    const b = el.querySelector("b")!;
    button.focus();
    button.click();
    button.click();
    await tick();
    expect(b.textContent).toBe("n: 2");
    expect(render).toHaveBeenCalledTimes(1);
    expect(el.querySelector("b")).toBe(b);
    expect(document.activeElement).toBe(button);
  });

  it("keeps the same text node, so a selection stays", async () => {
    const s = store({ count: 0 });
    const el = mount(() => h("b", null, () => s.count));
    const node = Array.from(el.querySelector("b")!.childNodes).find((n) => (n as Text).data == "0");
    s.count++;
    await tick();
    expect((node as Text).data).toBe("1");
    expect(node!.isConnected).toBe(true);
  });

  it("runs once for several writes in one event", async () => {
    const s = store({ a: 0, b: 0 });
    const fn = vi.fn(() => s.a + s.b);
    const el = mount(() => h("b", null, fn));
    s.a++;
    s.a++;
    s.b++;
    await tick();
    expect(fn).toHaveBeenCalledTimes(2);
    expect(el.textContent).toBe("3");
  });

  it("updates attributes, booleans and plain-value properties", async () => {
    const s = store({ open: false, name: "a", busy: false, text: "x" });
    const el = mount(() => [
      h("p", { hidden: () => !s.open, class: () => "c-" + s.name }),
      h("input", { ".value": () => s.text, ".disabled": () => s.busy }),
    ]);
    const p = el.querySelector("p")!;
    const input = el.querySelector("input")!;
    expect([p.hidden, p.className, input.value, input.disabled]).toEqual([true, "c-a", "x", false]);
    Object.assign(s, { open: true, name: "b", busy: true, text: "y" });
    await tick();
    expect([p.hidden, p.className, input.value, input.disabled]).toEqual([false, "c-b", "y", true]);
  });

  it("does not set a property that already has the value, so the caret stays", async () => {
    const s = store({ text: "" });
    const el = mount(() =>
      h("input", {
        ".value": () => s.text,
        oninput: (e: Event) => (s.text = (e.target as HTMLInputElement).value),
      })
    );
    const input = el.querySelector("input")!;
    input.focus();
    input.value = "hello";
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new Event("input"));
    await tick();
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(2);
    s.text = "reset";
    await tick();
    expect(input.value).toBe("reset");
  });

  it("still passes callbacks to properties", async () => {
    class Child extends JodsElement {
      static props = { onPick: null as null | (() => void), label: "" };
    }
    const name = tag();
    Child.define(name);
    const s = store({ label: "a" });
    const pick = vi.fn();
    const click = vi.fn();
    const el = mount(() => [
      h(name, { ".onPick": pick, ".label": () => s.label }),
      h("button", { ".onclick": click }),
    ]);
    const child = el.querySelector(name) as any;
    expect(child.onPick).toBe(pick);
    expect(pick).not.toHaveBeenCalled();
    expect(child.label).toBe("a");
    s.label = "b";
    await tick();
    expect(child.label).toBe("b");
    el.querySelector("button")!.click();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("shows and hides elements, and keeps what is around them", async () => {
    const s = store({ open: false, n: 1 });
    const el = mount(() =>
      h("div", null, "a", () => s.open && h("i", null, () => s.n), "b")
    );
    expect(el.textContent).toBe("ab");
    s.open = true;
    await tick();
    expect(el.textContent).toBe("a1b");
    s.n = 2;
    await tick();
    expect(el.textContent).toBe("a2b");
    s.open = false;
    await tick();
    expect(el.textContent).toBe("ab");
  });

  it("nested functions at the edge of a list stay in place", async () => {
    const s = store({ on: true, tail: "t" });
    const el = mount(() =>
      h("div", null, () => ["x", () => s.on && "y", () => s.tail], "z")
    );
    s.on = false;
    await tick();
    expect(el.textContent).toBe("xtz");
    Object.assign(s, { on: true, tail: "T" });
    await tick();
    expect(el.textContent).toBe("xyTz");
  });

  it("a change in one row does not touch the list", async () => {
    const s = store({ items: [{ t: "a" }, { t: "b" }] });
    const list = vi.fn(() => s.items.map((x) => h("li", null, () => x.t)));
    const el = mount(() => h("ul", null, list));
    const rows = Array.from(el.querySelectorAll("li"));
    s.items[1].t = "B";
    await tick();
    expect(el.textContent).toBe("aB");
    expect(list).toHaveBeenCalledTimes(1);
    expect(Array.from(el.querySelectorAll("li"))).toEqual(rows);
    s.items.push({ t: "c" });
    await tick();
    expect(el.textContent).toBe("aBc");
    s.items = s.items.filter((x) => x.t != "a");
    await tick();
    expect(el.textContent).toBe("Bc");
  });

  it("keeps an element you return again, with its focus", async () => {
    const s = store({ items: ["a", "b"] });
    const input = h("input");
    const el = mount(() => h("div", null, () => [...s.items, input]));
    input.focus();
    s.items = ["c"];
    await tick();
    expect(el.textContent).toBe("c");
    expect(document.activeElement).toBe(input);
  });

  it.each(["tracked", "store field"])("leaves no subscriber after removal (%s)", async (how) => {
    const s = store({ n: 0, list: [1, 2] });
    const seen = new Map<any, Set<Set<unknown>>>();
    const spy = <T>(v: T) => {
      const sub: any = getCurrentSubscriber();
      seen.set(sub, new Set(sub._fx));
      return v;
    };
    const fn = vi.fn(() => spy(s.n));
    const el = mount(
      () => h("ul", null, fn, () => spy(s.list.map((x) => h("li", null, () => spy(s.n + x))))),
      how == "tracked" ? {} : { store: s }
    );
    s.n = 1;
    s.list.push(3);
    await tick();
    const live = () => [...seen].filter(([sub, sets]) => [...sets].some((set) => set.has(sub)));
    // fn, the list, and three rows. The first two rows were dropped with the old list.
    expect(live().length).toBe(5);
    fn.mockClear();
    s.n = 2; // queued, then removed
    el.remove();
    await tick();
    expect(live().length).toBe(0);
    s.n = 3;
    await tick();
    expect(fn).not.toHaveBeenCalled();
    // reconnect: a fresh start with today's values
    document.body.append(el);
    expect(el.textContent).toBe("3456");
    s.n = 0;
    await tick();
    expect(el.textContent).toBe("0123");
  });

  it("works with a declared store: render() runs once", async () => {
    const s = store({ n: 0, m: 0 });
    const render = vi.fn(() => h("b", null, () => s.n));
    const el = mount(render, { store: s });
    s.n++;
    await tick();
    expect(el.textContent).toBe("1");
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("render() may still read the store itself; old live functions end", async () => {
    const s = store({ user: null as null | { name: string } });
    const fn = vi.fn(() => s.user!.name);
    const el = mount(() => (s.user ? h("b", null, fn) : "none") as any);
    s.user = { name: "Ann" };
    await tick();
    expect(el.textContent).toBe("Ann");
    s.user.name = "Bob";
    await tick();
    expect(el.textContent).toBe("Bob");
    fn.mockClear();
    s.user = null;
    await tick();
    expect(fn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("an outer function runs before the ones inside it", async () => {
    const s = store({ user: { name: "Ann" } as null | { name: string } });
    const el = mount(() => h("div", null, () => s.user && h("b", null, () => s.user!.name)));
    s.user!.name = "Bob"; // tells the inner one first
    s.user = null;
    await tick();
    expect(el.textContent).toBe("");
    expect(error).not.toHaveBeenCalled();
  });

  it("an error is logged, the others go on, and the next change recovers", async () => {
    const s = store({ n: 0 });
    const el = mount(() => [
      h("i", null, () => {
        if (s.n == 1) throw new Error("boom");
        return s.n;
      }),
      h("b", null, () => s.n),
    ]);
    s.n = 1;
    await tick();
    expect(error).toHaveBeenCalledTimes(1);
    expect(el.textContent).toBe("01");
    s.n = 2;
    await tick();
    expect(el.textContent).toBe("22");
  });

  it("two functions that keep changing each other do not freeze the page", async () => {
    const s = store({ a: 0, b: 0 });
    mount(() => [h("i", null, () => (s.b = s.a + 1)), h("b", null, () => (s.a = s.b + 1))]);
    await tick();
    expect(error).toHaveBeenCalledWith("[jods/h] live functions never settle");
  });

  it("reads computed values, and a batch gives one update", async () => {
    const s = store({ items: [1, 2], total: computed(() => 0) as unknown as number });
    s.total = computed(() => s.items.reduce((a, b) => a + b, 0)) as unknown as number;
    const fn = vi.fn(() => s.total);
    const el = mount(() => h("b", null, fn));
    expect(el.textContent).toBe("3");
    batch(s, () => {
      s.items.push(3);
      s.items.push(4);
    });
    await tick();
    expect(el.textContent).toBe("10");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("throws outside render(), and says where it works", () => {
    expect(() => h("b", null, () => 1)).toThrow("only works in render()");
    expect(() => h("b", { class: () => "a" })).toThrow("only works in render()");
    expect(h("b", { onclick: () => 1 }, "ok").textContent).toBe("ok");
  });

  it("build() of a nested element does not belong to the parent's render()", async () => {
    const s = store({ n: 0 });
    const built: unknown[] = [];
    class Child extends JodsElement {
      build() {
        built.push(getCurrentSubscriber(), s.n);
      }
    }
    const name = tag();
    Child.define(name);
    const render = vi.fn(() => html`<p>${h(name)}</p>`);
    mount(render);
    expect(built).toEqual([null, 0]);
    s.n++;
    await tick();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("works in an element inside a jods/html template", async () => {
    const s = store({ n: 0, title: "a" });
    class Child extends JodsElement {
      render() {
        return h("b", null, () => s.n);
      }
    }
    const name = tag();
    Child.define(name);
    const el = mount(() => html`<h1>${s.title}</h1>${h(name)}`);
    s.title = "b";
    await tick();
    s.n = 5;
    await tick();
    expect(el.textContent).toBe("b5");
  });

  it("warns when a second render() replaces the focused element with a copy", async () => {
    const s = store({ n: 0, page: 1 });
    const el = mount(() =>
      s.page == 1 ? [h("button", { onclick: () => s.n++ }, "+"), h("b", null, s.n)] : h("p")
    );
    el.querySelector("button")!.focus();
    s.n++;
    await tick();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("replaced the focused <button>"));
    warn.mockClear();
    el.querySelector("button")!.focus();
    s.page = 2; // a real change of page is fine
    await tick();
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns about a bare function returned from render()", () => {
    mount(() => [h("b"), () => 1]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Put it inside an element"));
  });

  it("warns that static hydrate ignores live functions", () => {
    class El extends JodsElement {
      static hydrate = true;
      render() {
        return h("b", null, () => 1);
      }
    }
    const name = tag();
    El.define(name);
    document.body.innerHTML = `<${name}><b>1</b></${name}>`;
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("static hydrate"));
  });
});
