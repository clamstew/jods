/**
 * JodsElement.render() may return a Node or Node[] (including DocumentFragment,
 * Element, Text, and mixed skip/primitive children). Mounting uses
 * replaceChildren on this.root. Imperative render() that returns undefined
 * must keep manually mutated DOM.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store } from "../../core";
import { JodsElement, type JodsRenderResult } from "../../element";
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
  flush();
});

afterEach(() => {
  document.body.innerHTML = "";
  flush();
});

describe("JodsElement Node render mounting", () => {
  it("mounts a Node returned from render() in light DOM", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      store = s;
      render() {
        return h("b", null, String(s.n));
      }
    }
    El.define(uniqueName("node-light"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("1");
    s.n = 4;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("4");
  });

  it("mounts document.createElement() returned from render()", () => {
    class El extends JodsElement {
      render() {
        const d = document.createElement("div");
        d.textContent = "plain";
        return d;
      }
    }
    El.define(uniqueName("node-create"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("div")!.textContent).toBe("plain");
  });

  it("mounts a Node into the shadow root when static shadow is true", async () => {
    const s = store({ n: 2 });
    class El extends JodsElement {
      static shadow = true;
      store = s;
      render() {
        return h("span", null, String(s.n));
      }
    }
    El.define(uniqueName("node-shadow"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.shadowRoot).toBeTruthy();
    expect(el.querySelector("span")).toBeNull();
    expect(el.shadowRoot!.querySelector("span")!.textContent).toBe("2");
    s.n = 9;
    await tick();
    expect(el.shadowRoot!.querySelector("span")!.textContent).toBe("9");
  });

  it("mounts DocumentFragment and Text nodes", () => {
    class FragEl extends JodsElement {
      render() {
        const frag = document.createDocumentFragment();
        const a = document.createElement("i");
        a.textContent = "A";
        const b = document.createElement("i");
        b.textContent = "B";
        frag.append(a, b);
        return frag;
      }
    }
    class TextEl extends JodsElement {
      render() {
        return document.createTextNode("hello");
      }
    }
    FragEl.define(uniqueName("node-frag"));
    TextEl.define(uniqueName("node-text"));
    const fragEl = new FragEl();
    const textEl = new TextEl();
    document.body.append(fragEl, textEl);
    flush();
    expect(Array.from(fragEl.querySelectorAll("i")).map((n) => n.textContent)).toEqual([
      "A",
      "B",
    ]);
    expect(textEl.textContent).toBe("hello");
  });

  it("mounts a Node[] and updates reactively on store changes", async () => {
    const s = store({
      items: ["A", "B"],
    });
    class List extends JodsElement {
      store = s;
      render() {
        return s.items.map((label) => h("li", null, label));
      }
    }
    List.define(uniqueName("node-arr"));
    const el = new List();
    document.body.appendChild(el);
    flush();
    expect(Array.from(el.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "A",
      "B",
    ]);
    s.items = ["B2", "C"];
    await tick();
    expect(Array.from(el.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "B2",
      "C",
    ]);
  });

  it("mounts a mixed Node[] with strings, numbers, and skipped values", () => {
    class El extends JodsElement {
      render() {
        const em = document.createElement("em");
        em.textContent = "x";
        return [em, " ", 7, null, undefined, false, true, [h("b", null, "z")]];
      }
    }
    El.define(uniqueName("node-mixed"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("x 7z");
    expect(el.querySelector("em")).toBeTruthy();
    expect(el.querySelector("b")!.textContent).toBe("z");
  });

  it("clears children when render() returns null", async () => {
    const s = store({ show: true });
    class El extends JodsElement {
      store = s;
      render() {
        return s.show ? h("b", null, "on") : null;
      }
    }
    El.define(uniqueName("node-null"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("on");
    s.show = false;
    await tick();
    expect(el.querySelector("b")).toBeNull();
    expect(el.childNodes.length).toBe(0);
  });

  it("clears children when render() returns false", async () => {
    const s = store({ show: true });
    class El extends JodsElement {
      store = s;
      render() {
        return s.show ? h("b", null, "on") : false;
      }
    }
    El.define(uniqueName("node-false"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.childNodes.length).toBe(1);
    s.show = false;
    await tick();
    expect(el.childNodes.length).toBe(0);
  });

  it("preserves manually mutated DOM when imperative render() returns undefined", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.n);
      }
    }
    El.define(uniqueName("node-undef"));
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("1");
    s.n = 3;
    await tick();
    expect(el.textContent).toBe("3");
  });

  it("preserves build() children when render() returns undefined after patching", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        this.b = document.createElement("b");
        root.append(this.b);
      }
      render() {
        this.b.textContent = String(s.n);
      }
    }
    El.define(uniqueName("node-build"));
    const el = new El();
    document.body.appendChild(el);
    const b = el.querySelector("b")!;
    flush();
    expect(b.textContent).toBe("1");
    s.n = 8;
    await tick();
    expect(el.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("8");
  });

  it("keeps static hydrate DOM until the first state change, then mounts the Node", async () => {
    const s = store({ n: 1, other: 0 });
    class El extends JodsElement {
      static hydrate = true;
      store = s;
      render() {
        return h("b", { class: "live" }, String(s.n));
      }
    }
    const tag = uniqueName("node-hy");
    El.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = `<b class="static">1</b>`;
    const staticNode = el.querySelector("b.static")!;
    document.body.appendChild(el);
    expect(el.querySelector("b.static")).toBe(staticNode);
    expect(el.querySelector("b.live")).toBeNull();

    s.other = 9;
    await tick();
    expect(el.querySelector("b.static")).toBe(staticNode);

    s.n = 2;
    await tick();
    expect(el.querySelector("b.static")).toBeNull();
    expect(el.querySelector("b.live")!.textContent).toBe("2");
  });

  it("hydrates shadow DOM, then mounts a returned Node on first mutation", async () => {
    const s = store({ n: 3 });
    class El extends JodsElement {
      static shadow = true;
      static hydrate = true;
      store = s;
      render() {
        return h("span", { class: "live" }, String(s.n));
      }
    }
    const tag = uniqueName("node-hy-s");
    El.define(tag);
    const el = document.createElement(tag) as El;
    const shadow = el.attachShadow({ mode: "open" });
    shadow.innerHTML = `<span class="static">3</span>`;
    const staticNode = shadow.querySelector("span.static")!;
    document.body.appendChild(el);
    expect(shadow.querySelector("span.static")).toBe(staticNode);
    expect(shadow.querySelector("span.live")).toBeNull();

    s.n = 8;
    await tick();
    expect(shadow.querySelector("span.static")).toBeNull();
    expect(shadow.querySelector("span.live")!.textContent).toBe("8");
    expect(el.querySelector("span")).toBeNull();
  });

  it("still mounts html`...` results through the render protocol", async () => {
    const s = store({ n: 1 });
    class El extends JodsElement {
      store = s;
      render() {
        return html`<b>${s.n}</b>`;
      }
    }
    El.define(uniqueName("node-html"));
    const el = new El();
    document.body.appendChild(el);
    const b = el.querySelector("b")!;
    flush();
    expect(b.textContent).toBe("1");
    s.n = 5;
    await tick();
    expect(el.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("5");
  });

  it("types Node, Node[], null, and void as valid render() returns", () => {
    class NodeEl extends JodsElement {
      render(): JodsRenderResult {
        return h("b", null, "ok");
      }
    }
    class ArrEl extends JodsElement {
      render(): Node[] {
        return [h("i"), h("i")];
      }
    }
    class NullEl extends JodsElement {
      render(): null {
        return null;
      }
    }
    class VoidEl extends JodsElement {
      render(): void {
        this.textContent = "v";
      }
    }
    NodeEl.define(uniqueName("node-type-n"));
    ArrEl.define(uniqueName("node-type-a"));
    NullEl.define(uniqueName("node-type-0"));
    VoidEl.define(uniqueName("node-type-v"));
    const n = new NodeEl();
    const a = new ArrEl();
    const z = new NullEl();
    const v = new VoidEl();
    document.body.append(n, a, z, v);
    flush();
    expect(n.querySelector("b")!.textContent).toBe("ok");
    expect(a.querySelectorAll("i").length).toBe(2);
    expect(z.childNodes.length).toBe(0);
    expect(v.textContent).toBe("v");
  });
});
