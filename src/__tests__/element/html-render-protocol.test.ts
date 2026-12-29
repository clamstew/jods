/**
 * JodsElement.render() may return an html`...` result (or any object with
 * Symbol.for("jods.render")). jods/element stays decoupled from jods/html.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html, type HtmlResult } from "../../html";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));
const RENDER = Symbol.for("jods.render");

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

describe("JodsElement html render protocol", () => {
  it("mounts html`...` returned from render() on connect", () => {
    const s = store({ count: 3 });
    class Counter extends JodsElement {
      store = s;
      render() {
        return html`<b>${s.count}</b>`;
      }
    }
    Counter.define(uniqueName("proto-init"));
    const el = new Counter();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("3");
  });

  it("updates html`...` in place on store mutation", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      render() {
        return html`<b>${s.count}</b>`;
      }
    }
    Counter.define(uniqueName("proto-mut"));
    const el = new Counter();
    document.body.appendChild(el);
    const b = el.querySelector("b")!;
    flush();
    expect(b.textContent).toBe("0");
    s.count = 4;
    await tick();
    expect(el.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("4");
  });

  it("renders keyed lists and dynamic expressions from html`...`", async () => {
    const s = store({
      items: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
      show: true,
    });
    class List extends JodsElement {
      store = s;
      render() {
        return html`
          <ul>
            ${s.items.map(
              (item) => html`<li data-id=${item.id}>${item.label}</li>`
            )}
          </ul>
          <p>${s.show ? "on" : "off"}</p>
        `;
      }
    }
    List.define(uniqueName("proto-list"));
    const el = new List();
    document.body.appendChild(el);
    flush();
    expect(Array.from(el.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "A",
      "B",
    ]);
    expect(el.querySelector("p")!.textContent).toBe("on");
    s.items = [
      { id: "b", label: "B2" },
      { id: "c", label: "C" },
    ];
    s.show = false;
    await tick();
    expect(Array.from(el.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "B2",
      "C",
    ]);
    expect(el.querySelector("p")!.textContent).toBe("off");
  });

  it("wires event handlers from html`...` returned by render()", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      render() {
        return html`<button @click=${() => s.count++}>+</button><b>${s.count}</b>`;
      }
    }
    Counter.define(uniqueName("proto-evt"));
    const el = new Counter();
    document.body.appendChild(el);
    el.querySelector("button")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("1");
  });

  it("renders html`...` into a shadow root when static shadow is true", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      static shadow = true;
      store = s;
      render() {
        return html`<span>${s.n}</span>`;
      }
    }
    El.define(uniqueName("proto-shadow"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.shadowRoot).toBeTruthy();
    expect(el.querySelector("span")).toBeNull();
    expect(el.shadowRoot!.querySelector("span")!.textContent).toBe("1");
    s.n = 8;
    await tick();
    expect(el.shadowRoot!.querySelector("span")!.textContent).toBe("8");
  });

  it("does not re-render html`...` for unread store keys", async () => {
    const s = store({ a: 1, b: 1 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        return html`<b>${s.a}</b>`;
      }
    }
    El.define(uniqueName("proto-fg"));
    document.body.appendChild(new El());
    flush();
    expect(renders).toBe(1);
    s.b = 99;
    await tick();
    expect(renders).toBe(1);
    s.a = 2;
    await tick();
    expect(renders).toBe(2);
  });

  it("tracks keys from two stores when render() returns html`...`", async () => {
    const a = store({ n: 1, unused: 0 });
    const b = store({ m: 2, unused: 0 });
    let renders = 0;
    class El extends JodsElement {
      stores = [a, b];
      render() {
        renders++;
        return html`<b>${a.n}:${b.m}</b>`;
      }
    }
    El.define(uniqueName("proto-multi"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("1:2");
    expect(renders).toBe(1);
    a.unused = 9;
    b.unused = 9;
    await tick();
    expect(renders).toBe(1);
    a.n = 3;
    await tick();
    expect(renders).toBe(2);
    expect(el.querySelector("b")!.textContent).toBe("3:2");
    b.m = 4;
    await tick();
    expect(renders).toBe(3);
    expect(el.querySelector("b")!.textContent).toBe("3:4");
  });

  it("re-renders html`...` cleanly after disconnect and reconnect", async () => {
    const s = store({ n: 1 });
    let renders = 0;
    class El extends JodsElement {
      store = s;
      render() {
        renders++;
        return html`<b>${s.n}</b>`;
      }
    }
    El.define(uniqueName("proto-re"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("1");
    expect(renders).toBe(1);
    el.remove();
    s.n = 5;
    await tick();
    expect(renders).toBe(1);
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("5");
    expect(renders).toBe(2);
    s.n = 6;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("6");
  });

  it("catches a throw inside render() and keeps later html paints working", async () => {
    const s = store({ n: 0, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        if (s.boom) throw new Error("boom");
        return html`<b>${s.n}</b>`;
      }
    }
    El.define(uniqueName("proto-throw-render"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(err).toHaveBeenCalled();
    s.boom = false;
    await tick();
    s.n = 3;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("3");
    err.mockRestore();
  });

  it("catches a throw inside [Symbol.for(jods.render)] and keeps later paints working", async () => {
    const s = store({ n: 1, boom: true });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class El extends JodsElement {
      store = s;
      render() {
        const n = s.n;
        return {
          [RENDER](_root: ParentNode) {
            if (s.boom) throw new Error("protocol boom");
            void this;
            void n;
          },
        };
      }
    }
    El.define(uniqueName("proto-throw-hook"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(err).toHaveBeenCalled();
    const callsAfterThrow = err.mock.calls.length;
    s.boom = false;
    await tick();
    s.n = 2;
    await tick();
    expect(err.mock.calls.length).toBe(callsAfterThrow);
    err.mockRestore();
  });

  it("keeps imperative render() returning void", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("proto-void"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("1");
    s.n = 2;
    await tick();
    expect(el.textContent).toBe("2");
  });

  it("ignores non-renderable return values", async () => {
    const s = store({ n: 0 });
    const values: unknown[] = [
      undefined,
      "text",
      7,
      { plain: true },
      { [RENDER]: "nope" },
    ];
    for (const value of values) {
      const err = vi.spyOn(console, "error").mockImplementation(() => {});
      class El extends JodsElement {
        store = s;
        render() {
          this.dataset.n = String(s.n);
          return value as never;
        }
      }
      El.define(uniqueName("proto-ignore"));
      const el = new El();
      document.body.appendChild(el);
      flush();
      expect(el.dataset.n).toBe(String(s.n));
      expect(err).not.toHaveBeenCalled();
      s.n++;
      await tick();
      expect(el.dataset.n).toBe(String(s.n));
      expect(err).not.toHaveBeenCalled();
      el.remove();
      err.mockRestore();
    }
  });

  it("invokes a custom renderable object with this.root", async () => {
    const s = store({ n: 1 });
    const seen: ParentNode[] = [];
    class El extends JodsElement {
      store = s;
      render() {
        const n = s.n;
        return {
          [RENDER](root: ParentNode) {
            seen.push(root);
            (root as HTMLElement).textContent = String(n);
          },
        };
      }
    }
    El.define(uniqueName("proto-custom"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(seen).toEqual([el.root]);
    expect(el.textContent).toBe("1");
    s.n = 9;
    await tick();
    expect(el.textContent).toBe("9");
    expect(seen).toHaveLength(2);
  });

  it("types html`...` as a valid render() return", () => {
    class El extends JodsElement {
      render(): HtmlResult {
        return html`<b>ok</b>`;
      }
    }
    El.define(uniqueName("proto-type"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("ok");
  });
});
