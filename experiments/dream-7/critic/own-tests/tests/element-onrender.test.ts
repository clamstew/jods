import { afterEach, expect, it, vi } from "vitest";
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { assign } from "/tmp/claude-0/s/136392346579/scratchpad/dream/main/src/core/store/engine";
import { html as hydrateHtml } from "/tmp/claude-0/s/136392346579/scratchpad/dream/main/src/html/hydrate";

let n = 0;
function make<T extends typeof JodsElement>(ctor: T): InstanceType<T> {
  const tag = `on-render-${++n}`;
  ctor.define(tag);
  return document.createElement(tag) as InstanceType<T>;
}
const tick = () => Promise.resolve();
const settle = () => new Promise((done) => setTimeout(done));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it("runs after the first render and after each later one, with the new DOM", async () => {
  const s = store({ count: 0 });
  const log: string[] = [];
  class El extends JodsElement {
    onconnect() {
      log.push("connect");
    }
    render() {
      log.push("render");
      return html`<b>${s.count}</b>`;
    }
    onrender() {
      log.push(`after ${this.querySelector("b")!.textContent} ${this.isConnected}`);
    }
  }
  document.body.append(make(El));
  expect(log).toEqual(["connect", "render", "after 0 true"]);

  s.count++;
  s.count++;
  expect(log).toHaveLength(3);
  await tick();
  expect(log.slice(3)).toEqual(["render", "after 2 true"]);
});

it("focuses a field that the same render made", async () => {
  const s = store({ editing: false });
  class El extends JodsElement {
    render() {
      return html`${s.editing && html`<input />`}`;
    }
    onrender() {
      this.querySelector("input")?.focus();
    }
  }
  const el = make(El);
  document.body.append(el);
  s.editing = true;
  await tick();
  expect(document.activeElement).toBe(el.querySelector("input"));
});

it.each([true, false])(
  "a value read only in onrender() renders again (declared store: %s)",
  async (declared) => {
    const s = store({ open: false });
    const seen: boolean[] = [];
    class El extends JodsElement {
      store = declared ? s : undefined;
      render() {
        return html`<dialog></dialog>`;
      }
      onrender() {
        seen.push(s.open);
      }
    }
    document.body.append(make(El));
    s.open = true;
    await tick();
    expect(seen).toEqual([false, true]);
  }
);

it.each([true, false])(
  "a write in it shows, also after the first render (declared store: %s)",
  async (declared) => {
    const s = store({ width: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = declared ? s : undefined;
      render() {
        renders++;
        return html`<b>${s.width}</b>`;
      }
      onrender() {
        s.width = 300;
      }
    }
    const el = make(El);
    document.body.append(el);
    await settle();
    expect(el.querySelector("b")!.textContent).toBe("300");
    expect(renders).toBe(2);
  }
);

it.each([true, false])(
  "assign() in it shows too, and draws once more (declared store: %s)",
  async (declared) => {
    const s = store({ width: 0 });
    let renders = 0;
    class El extends JodsElement {
      store = declared ? s : undefined;
      render() {
        renders++;
        return html`<b>${s.width}</b>`;
      }
      onrender() {
        assign(s, { width: 300 });
      }
    }
    const el = make(El);
    document.body.append(el);
    await settle();
    expect(el.querySelector("b")!.textContent).toBe("300");
    expect(renders).toBe(2);
  }
);

it.each([
  ["an assignment", (s: any) => void s.count++],
  ["assign()", (s: any) => void assign(s, { count: s.count + 1 })],
])("stops a loop of writes by %s, and works again afterwards", async (_, write) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const s = store({ count: 0, loop: true });
  let renders = 0;
  class El extends JodsElement {
    store = s;
    render() {
      renders++;
      return html`<b>${s.count}</b>`;
    }
    onrender() {
      if (s.loop) write(s);
    }
  }
  const el = make(El);
  document.body.append(el);
  await settle();
  expect(renders).toBe(8);
  expect(warn).toHaveBeenCalledWith("[jods/element] render spin cap");

  s.loop = false;
  s.count = 100;
  await settle();
  expect(el.querySelector("b")!.textContent).toBe("100");
});

it("reports an error in it and keeps rendering, more than 8 times", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const s = store({ count: 0 });
  class El extends JodsElement {
    render() {
      return html`<b>${s.count}</b>`;
    }
    onrender() {
      throw new Error("mine");
    }
  }
  const el = make(El);
  document.body.append(el);
  for (let i = 1; i <= 12; i++) {
    s.count = i;
    await tick();
  }
  expect(el.querySelector("b")!.textContent).toBe("12");
  expect(error).toHaveBeenCalledTimes(13);
});

it("does not run when render() throws, or when the element has gone", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const s = store({ count: 0 });
  const after = vi.fn();
  class El extends JodsElement {
    render() {
      if (s.count == 1) throw new Error("render");
      if (s.count == 2) this.remove();
      return html`<b>${s.count}</b>`;
    }
    onrender() {
      after(s.count);
    }
  }
  const el = make(El);
  document.body.append(el);
  s.count = 1;
  await tick();
  s.count = 2; // removed while it renders
  await tick();
  expect(el.isConnected).toBe(false);
  s.count = 3;
  document.body.append(el);
  s.count = 4; // removed before the planned render
  el.remove();
  await settle();
  expect(after.mock.calls).toEqual([[0], [3]]);
});

it("runs with static hydrate, where the first render adopts the HTML", async () => {
  const s = store({ count: 0 });
  const after = vi.fn();
  class El extends JodsElement {
    static hydrate = true;
    render() {
      return hydrateHtml`<b>${s.count}</b>`;
    }
    onrender() {
      after(this.textContent);
    }
  }
  const el = make(El);
  el.innerHTML = "<b>from the server</b>";
  const node = el.querySelector("b")!;
  document.body.append(el);
  expect(el.querySelector("b")).toBe(node);
  expect(after.mock.calls).toEqual([["0"]]);
  s.count++;
  await tick();
  expect(after).toHaveBeenLastCalledWith("1");
  expect(el.querySelector("b")).toBe(node);
});

// What the guide says about handlers.
it("after `await null`, a handler sees the render of its change", async () => {
  const s = store({ editing: false });
  class El extends JodsElement {
    async edit() {
      s.editing = true;
      await null;
      this.querySelector("input")!.focus();
    }
    render() {
      return s.editing
        ? html`<input />`
        : html`<button @click=${() => this.edit()}>Edit</button>`;
    }
  }
  const el = make(El);
  document.body.append(el);
  el.querySelector("button")!.click();
  await settle();
  expect(document.activeElement).toBe(el.querySelector("input"));
});
