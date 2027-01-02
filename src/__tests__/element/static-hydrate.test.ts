/**
 * Opt-in static-first hydration (`static hydrate = true`) and the open
 * Declarative Shadow DOM warning when `static shadow` is missing.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { html } from "../../html/hydrate";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function warnText(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).join("\n");
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  flush();
  vi.restoreAllMocks();
});

describe("JodsElement static hydrate", () => {
  it("preserves Light DOM static HTML on connect, tracks store reads, then commits and patches", async () => {
    const s = store({ count: 0, other: 0 });
    let renders = 0;
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        renders++;
        return html`<b class="live">${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-light");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">0</b>`;
    const staticNode = el.querySelector("b.live")!;
    document.body.appendChild(el);

    flush();
    expect(renders).toBe(1);
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("0");

    s.other = 9;
    await tick();
    expect(renders).toBe(1);
    expect(el.querySelector("b.live")).toBe(staticNode);

    s.count = 1;
    await tick();
    expect(renders).toBe(2);
    const live = el.querySelector("b.live")!;
    flush();
    expect(live).toBe(staticNode);
    expect(live.textContent).toBe("1");

    s.count = 2;
    await tick();
    expect(renders).toBe(3);
    expect(el.querySelector("b.live")).toBe(live);
    expect(live.textContent).toBe("2");
  });

  it.each(["outer", "inner"])("keeps the fields of a component and of one inside it, %s first", async (first) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ name: "Ada", n: 1 }), outer = uniqueName("hy-outer"), inner = uniqueName("hy-inner");
    const parts = [`<label>`, ` <input></label><${inner}></${inner}>`], strings = Object.assign(parts, { raw: parts });
    class Inner extends JodsElement {
      render() {
        return html`<label>${s.n} pieces <input></label>`;
      }
    }
    class Outer extends JodsElement {
      render() {
        return html(strings, s.name); // `<label>${s.name} <input></label><hy-inner-1></hy-inner-1>`
      }
    }
    document.body.innerHTML = `<${outer}><label>Ada <input></label><${inner}><label>1 pieces <input></label></${inner}></${outer}>`;
    const fields = Array.from(document.querySelectorAll("input"));
    fields.forEach((field, i) => (field.value = `typed ${i}`));
    for (const name of first === "outer" ? [outer, inner] : [inner, outer]) define(name, name === outer ? Outer : Inner);
    s.name = "Grace";
    s.n = 2;
    await tick();
    expect(document.body.textContent).toBe("Grace 2 pieces ");
    expect(Array.from(document.querySelectorAll("input"))).toEqual(fields);
    expect(fields.map((field) => field.value)).toEqual(["typed 0", "typed 1"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("reuses an open DSD shadowRoot, preserves nodes on connect, and commits on first mutation", async () => {
    const s = store({ n: 3 });
    class Shadowed extends JodsElement {
      static shadow = true;
      static hydrate = true;
      render() {
        return html`<span class="live">${s.n}</span>`;
      }
    }
    const tag = uniqueName("hy-dsd");
    define(tag, Shadowed);
    const el = document.createElement(tag) as Shadowed;
    const shadow = el.attachShadow({ mode: "open" });
    shadow.innerHTML = `<span class="live">3</span>`;
    const staticNode = shadow.querySelector("span.live")!;
    const spy = vi.spyOn(el, "attachShadow");
    document.body.appendChild(el);

    flush();
    expect(spy).not.toHaveBeenCalled();
    expect(el.shadowRoot).toBe(shadow);
    expect(el.root).toBe(shadow);
    expect(shadow.querySelector("span.live")).toBe(staticNode);
    expect(el.querySelector("span")).toBeNull();

    s.n = 8;
    await tick();
    const live = shadow.querySelector("span.live")!;
    flush();
    expect(live).toBe(staticNode);
    expect(live.textContent).toBe("8");

    s.n = 9;
    await tick();
    expect(shadow.querySelector("span.live")).toBe(live);
    expect(live.textContent).toBe("9");
  });

  it("renders immediately on connect when the host is a whitespace-only empty shell", () => {
    const s = store({ count: 4 });
    class Empty extends JodsElement {
      static hydrate = true;
      render() {
        return html`<b>${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-empty");
    define(tag, Empty);
    const el = document.createElement(tag);
    el.innerHTML = "  \n ";
    flush();
    expect(el.firstElementChild).toBeNull();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("4");
  });

  it("commits fresh DOM on reconnect even before the first state mutation", async () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<b class="live">${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-re");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">1</b>`;
    const staticNode = el.querySelector("b.live")!;
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")).toBe(staticNode);

    el.remove();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")!.textContent).toBe("1");

    s.count = 2;
    await tick();
    expect(el.querySelector("b.live")!.textContent).toBe("2");
  });

  it("takes over with a prop that was set before connect", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-pre");
    define(tag, Counter);
    const el = document.createElement(tag) as Counter;
    el.innerHTML = `<b class="live">a:1</b>`;
    const node = el.firstChild;
    el.label = "pre";
    document.body.appendChild(el);
    expect(el.innerHTML).toBe(`<b class="live">pre:1</b>`);
    expect(el.firstChild).toBe(node);
  });

  it("commits when onconnect() sets an attribute", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      onconnect() {
        this.setAttribute("label", "from-connect");
      }
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-oc-attr");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">a:1</b>`;
    const node = el.querySelector("b.live")!;
    document.body.appendChild(el);
    expect(el.querySelector("b.live")).toBe(node);
    expect(node.textContent).toBe("from-connect:1");
  });

  it("commits when onconnect() mutates the store", () => {
    const s = store({ n: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      onconnect() {
        s.n = 7;
      }
      render() {
        return html`<b class="live">${s.n}</b>`;
      }
    }
    const tag = uniqueName("hy-oc-store");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">1</b>`;
    const node = el.querySelector("b.live")!;
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")).toBe(node);
    expect(node.textContent).toBe("7");
  });

  it("preserves static DOM when onconnect() only adds a listener", () => {
    const s = store({ n: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      onconnect() {
        this.addEventListener("click", () => {});
      }
      render() {
        return html`<b class="live">${s.n}</b>`;
      }
    }
    const tag = uniqueName("hy-oc-listen");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">1</b>`;
    const staticNode = el.querySelector("b.live")!;
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("1");
  });

  it("commits when onconnect() assigns a prop", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      onconnect() {
        this.label = "from-connect";
      }
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-oc-prop");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">a:1</b>`;
    const node = el.querySelector("b.live")!;
    document.body.appendChild(el);
    expect(el.querySelector("b.live")).toBe(node);
    expect(node.textContent).toBe("from-connect:1");
  });

  it("takes over with an attribute that was set before connect", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-pre-attr");
    define(tag, Counter);
    const el = document.createElement(tag) as Counter;
    el.innerHTML = `<b class="live">a:1</b>`;
    const node = el.firstChild;
    el.setAttribute("label", "pre");
    document.body.appendChild(el);
    expect(el.label).toBe("pre");
    expect(el.innerHTML).toBe(`<b class="live">pre:1</b>`);
    expect(el.firstChild).toBe(node);
  });

  it("preserves static DOM when innerHTML inserts SSR attributes into a connected container", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-ssr-in");
    define(tag, Counter);
    document.body.innerHTML = `<${tag} label="x"><b class="live">x:1</b></${tag}>`;
    const el = document.body.firstElementChild as Counter;
    const staticNode = el.querySelector("b.live")!;
    flush();
    expect(el.label).toBe("x");
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("x:1");
  });

  it("preserves static DOM when innerHTML inserts SSR attributes into a detached container", () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-ssr-det");
    define(tag, Counter);
    const box = document.createElement("div");
    box.innerHTML = `<${tag} label="x"><b class="live">x:1</b></${tag}>`;
    const el = box.firstElementChild as Counter;
    const staticNode = el.querySelector("b.live")!;
    flush();
    expect(el.isConnected).toBe(false);
    document.body.appendChild(box);
    flush();
    expect(el.label).toBe("x");
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("x:1");
  });

  it("commits on reconnect after a store change while disconnected", async () => {
    const s = store({ n: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<b class="live">${s.n}</b>`;
      }
    }
    const tag = uniqueName("hy-re-mut");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">1</b>`;
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")!.textContent).toBe("1");

    el.remove();
    s.n = 5;
    await tick();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")!.textContent).toBe("5");
  });

  it("still renders an empty shell when build() appends a child", () => {
    const s = store({ count: 4 });
    class Empty extends JodsElement {
      static hydrate = true;
      build(root: ParentNode) {
        root.appendChild(document.createElement("i"));
      }
      render() {
        return html`<b class="live">${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-build");
    define(tag, Empty);
    const el = document.createElement(tag);
    flush();
    expect(el.firstElementChild).toBeNull();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")!.textContent).toBe("4");
  });

  it("patches in place on this.update() after adopting SSR DOM", async () => {
    const s = store({ count: 5 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<b class="live">${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-upd");
    define(tag, Counter);
    const el = document.createElement(tag) as Counter;
    el.innerHTML = `<b class="live">5</b>`;
    const staticNode = el.querySelector("b.live")!;
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b.live")).toBe(staticNode);

    s.count = 6;
    el.update();
    await tick();
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("6");
  });

  it("commits on a prop or attribute change after a skipped connect paint", async () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      static hydrate = true;
      static props = { label: "a" };
      declare label: string;
      render() {
        return html`<b class="live">${this.label}:${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-prop");
    define(tag, Counter);
    const box = document.createElement("div");
    box.innerHTML = `<${tag} label="x"><b class="live">x:1</b></${tag}>`;
    const el = box.firstElementChild as Counter;
    const staticNode = el.querySelector("b.live")!;
    document.body.appendChild(box);
    flush();
    expect(el.querySelector("b.live")).toBe(staticNode);

    el.label = "y";
    await tick();
    expect(el.querySelector("b.live")).toBe(staticNode);
    expect(staticNode.textContent).toBe("y:1");
  });

  it("needs no option: html of jods/html/hydrate is enough", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      render() {
        return html`<b class="live">${s.count}</b>`;
      }
    }
    const tag = uniqueName("hy-default");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="live">0</b>`;
    const live = el.querySelector("b.live")!;
    document.body.appendChild(el);

    expect(el.querySelector("b.live")).toBe(live);
    expect(live.textContent).toBe("0");

    s.count = 1;
    await tick();
    expect(el.querySelector("b.live")).toBe(live);
    expect(live.textContent).toBe("1");
  });
});

describe("JodsElement open DSD warning", () => {
  it("warns when an open shadowRoot exists without static shadow = true", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class Light extends JodsElement {
      render() {
        this.textContent = "x";
      }
    }
    const tag = uniqueName("hy-dsd-warn");
    define(tag, Light);
    const el = document.createElement(tag);
    el.attachShadow({ mode: "open" }).innerHTML = `<b>ssr</b>`;
    document.body.appendChild(el);

    const text = warnText(warn);
    flush();
    expect(text).toMatch(/Light DOM/);
    expect(text).toMatch(/Declarative Shadow DOM/);
    expect(text).toMatch(/static shadow = true/);
  });

  it("does not warn when static shadow = true reuses the open shadowRoot", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class Shadowed extends JodsElement {
      static shadow = true;
      render() {
        return html`<b>ok</b>`;
      }
    }
    const tag = uniqueName("hy-dsd-ok");
    define(tag, Shadowed);
    const el = document.createElement(tag);
    el.attachShadow({ mode: "open" }).innerHTML = `<b>ssr</b>`;
    document.body.appendChild(el);

    flush();
    expect(warnText(warn)).not.toMatch(/Declarative Shadow DOM/);
    expect(el.shadowRoot!.querySelector("b")!.textContent).toBe("ok");
  });

  it("does not warn when NODE_ENV is production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      class Light extends JodsElement {}
      const tag = uniqueName("hy-dsd-prod");
      define(tag, Light);
      const el = document.createElement(tag);
      el.attachShadow({ mode: "open" });
      document.body.appendChild(el);
      flush();
      expect(warnText(warn)).not.toMatch(/Declarative Shadow DOM/);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("does not warn from the production dist build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: BuiltElement } = await import(
      pathToFileURL(distElement).href
    );
    class DistEl extends BuiltElement {}
    const tag = uniqueName("hy-dsd-dist");
    if (!customElements.get(tag)) customElements.define(tag, DistEl);
    const el = document.createElement(tag);
    el.attachShadow({ mode: "open" });
    document.body.appendChild(el);
    flush();
    expect(warnText(warn)).not.toMatch(/Declarative Shadow DOM/);
  });

  it("warns from the development dist build", async () => {
    const distDev = resolve(__dirname, "../../../dist/element.dev.js");
    if (!existsSync(distDev)) return;

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: DevElement } = await import(
      pathToFileURL(distDev).href
    );
    class DevEl extends DevElement {}
    const tag = uniqueName("hy-dsd-dev");
    if (!customElements.get(tag)) customElements.define(tag, DevEl);
    const el = document.createElement(tag);
    el.attachShadow({ mode: "open" });
    document.body.appendChild(el);
    const text = warnText(warn);
    flush();
    expect(text).toMatch(/Light DOM/);
    expect(text).toMatch(/Declarative Shadow DOM/);
    expect(text).toMatch(/static shadow = true/);
  });
});
