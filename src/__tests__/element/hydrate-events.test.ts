/**
 * static hydrate = true adopts SSR DOM, attaches @event handlers on connect,
 * and patches in place so focus survives the first state change.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { html as plainHtml } from "../../html";
import { html } from "../../html/hydrate";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));

/** `jods/html/hydrate` as it is in development. */
const loadDev = async () => {
  vi.resetModules();
  const dev: any = await import("../../html-hydrate.dev");
  (html as any).miss = dev.html.miss;
};

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  flush();
  vi.restoreAllMocks();
});

describe("static hydrate event adoption", () => {
  it("runs @click on SSR markup before any state change", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-click");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<button>0</button>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    flush();
    expect(el.querySelector("button")).toBe(button);
    button.click();
    await tick();
    expect(count.n).toBe(1);
    expect(el.querySelector("button")).toBe(button);
    expect(button.textContent).toBe("1");
  });

  it("keeps focus on the SSR button across the first and later updates", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-focus");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<button>0</button>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    button.focus();
    flush();
    expect(document.activeElement).toBe(button);

    button.click();
    await tick();
    expect(count.n).toBe(1);
    expect(el.querySelector("button")).toBe(button);
    expect(document.activeElement).toBe(button);

    count.n = 4;
    await tick();
    expect(button.textContent).toBe("4");
    expect(document.activeElement).toBe(button);
  });

  it("keeps focus in an SSR input while a later store write patches the label", async () => {
    const s = store({ label: "Name", draft: "Ada" });
    class Form extends JodsElement {
      static hydrate = true;
      render() {
        return html`<label>${s.label}<input .value=${s.draft} @input=${(e: Event) => (s.draft = (e.target as HTMLInputElement).value)} /></label>`;
      }
    }
    const tag = uniqueName("hy-input");
    define(tag, Form);
    const el = document.createElement(tag);
    el.innerHTML = `<label>Name<input /></label>`;
    const input = el.querySelector("input")!;
    document.body.appendChild(el);

    input.focus();
    flush();
    expect(document.activeElement).toBe(input);
    s.label = "Full name";
    await tick();
    expect(el.querySelector("input")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(el.querySelector("label")!.textContent).toContain("Full name");
  });

  it("attaches nested and sibling event listeners on connect", async () => {
    const s = store({ n: 0, m: 0 });
    class Panel extends JodsElement {
      static hydrate = true;
      render() {
        return html`<div>
          <button class="a" @click=${() => s.n++}>${s.n}</button>
          <span><button class="b" @click=${() => s.m++}>${s.m}</button></span>
        </div>`;
      }
    }
    const tag = uniqueName("hy-nested");
    define(tag, Panel);
    const el = document.createElement(tag);
    el.innerHTML = `<div><button class="a">0</button><span><button class="b">0</button></span></div>`;
    const a = el.querySelector("button.a") as HTMLButtonElement;
    const b = el.querySelector("button.b") as HTMLButtonElement;
    document.body.appendChild(el);

    a.click();
    b.click();
    b.click();
    await tick();
    expect(s.n).toBe(1);
    expect(s.m).toBe(2);
    expect(el.querySelector("button.a")).toBe(a);
    expect(el.querySelector("button.b")).toBe(b);
    expect(a.textContent).toBe("1");
    expect(b.textContent).toBe("2");
  });

  it("hydrates a list of nested templates and keeps row identity", async () => {
    const s = store({
      items: [
        { id: 1, text: "A" },
        { id: 2, text: "B" },
      ],
    });
    class List extends JodsElement {
      static hydrate = true;
      render() {
        return html`<ul>
          ${s.items.map(
            (item) =>
              html`<li key=${item.id}><button @click=${() => (item.text = item.text + "!")}>${item.text}</button></li>`
          )}
        </ul>`;
      }
    }
    const tag = uniqueName("hy-list");
    define(tag, List);
    const el = document.createElement(tag);
    el.innerHTML = `<ul><li><button>A</button></li><li><button>B</button></li></ul>`;
    const first = el.querySelector("li")!;
    const button = first.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    button.click();
    await tick();
    expect(s.items[0].text).toBe("A!");
    expect(el.querySelector("li")).toBe(first);
    expect(first.querySelector("button")).toBe(button);
    expect(button.textContent).toBe("A!");
  });

  it("adopts open Declarative Shadow DOM and handles @click immediately", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static shadow = true;
      static hydrate = true;
      render() {
        return html`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-dsd-click");
    define(tag, Counter);
    const el = document.createElement(tag);
    const shadow = el.attachShadow({ mode: "open" });
    shadow.innerHTML = `<button>0</button>`;
    const button = shadow.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    button.click();
    await tick();
    expect(count.n).toBe(1);
    expect(shadow.querySelector("button")).toBe(button);
    expect(button.textContent).toBe("1");
  });

  it("adopts a multiline template whose SSR HTML has no extra whitespace", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`
          <button @click=${() => count.n++}>${count.n}</button>
        `;
      }
    }
    const tag = uniqueName("hy-multi");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<button>0</button>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);
    button.focus();
    button.click();
    await tick();
    expect(count.n).toBe(1);
    expect(el.querySelector("button")).toBe(button);
    expect(document.activeElement).toBe(button);
  });

  it("falls back safely when the SSR structure does not match the template", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await loadDev();
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-miss");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<span>0</span>`;
    document.body.appendChild(el);

    const button = el.querySelector("button") as HTMLButtonElement | null;
    expect(button).toBeTruthy();
    expect(el.querySelector("span")).toBeNull();
    button!.click();
    await tick();
    expect(count.n).toBe(1);
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(
      /did not match the template/
    );
  });

  it("the published entry is quiet when it cannot take over the HTML. The one for development warns", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return html`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-prod");
    define(tag, Counter);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const show = () => {
      const el = document.createElement(tag);
      el.innerHTML = `<i>0</i>`;
      document.body.appendChild(el);
      flush();
      expect(el.querySelector("button")).toBeTruthy();
      return warn.mock.calls.map((c) => String(c[0]));
    };
    delete (html as any).miss;
    expect(show().filter((t) => !t.includes("does nothing"))).toEqual([]);
    await loadDev();
    expect(show().filter((t) => !t.includes("does nothing"))).toEqual([expect.stringMatching(/did not match the template/)]);
  });

  it("writes aria-* true and false as text on adopted SSR nodes", async () => {
    const s = store({ open: false, label: "Menu" });
    class Panel extends JodsElement {
      static hydrate = true;
      render() {
        return html`<button aria-expanded=${s.open as never}>${s.label}</button>`;
      }
    }
    const tag = uniqueName("hy-aria");
    define(tag, Panel);
    const el = document.createElement(tag);
    el.innerHTML = `<button aria-expanded="false">Menu</button>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    flush();
    expect(el.querySelector("button")).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");

    s.open = true;
    await tick();
    expect(el.querySelector("button")).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("binds @click and dynamic attributes to the right nodes when SSR HTML has a foreign comment", async () => {
    const s = store({ cls: "primary" });
    let clicks = 0;
    class Box extends JodsElement {
      static hydrate = true;
      render() {
        return html`<div>
          <span>Label</span>
          <button class=${s.cls} @click=${() => clicks++}>Go</button>
        </div>`;
      }
    }
    const tag = uniqueName("hy-cmt");
    define(tag, Box);
    const el = document.createElement(tag);
    el.innerHTML = `<div><!-- note --><span>Label</span><button class="old">Go</button></div>`;
    const span = el.querySelector("span")!;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    flush();
    expect(el.querySelector("button")).toBe(button);
    expect(button.getAttribute("class")).toBe("primary");
    expect(span.getAttribute("class")).toBeNull();
    button.click();
    await tick();
    expect(clicks).toBe(1);
    span.click();
    await tick();
    expect(clicks).toBe(1);
  });

  it("adopts in place when the static template comment is also in the SSR HTML", async () => {
    let clicks = 0;
    class Box extends JodsElement {
      static hydrate = true;
      render() {
        return html`<div><!-- tpl-note --><button @click=${() => clicks++}>Go</button></div>`;
      }
    }
    const tag = uniqueName("hy-keep-cmt");
    define(tag, Box);
    const el = document.createElement(tag);
    el.innerHTML = `<div><!-- tpl-note --><button>Go</button></div>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    flush();
    expect(el.querySelector("button")).toBe(button);
    button.click();
    await tick();
    expect(clicks).toBe(1);
    expect(el.querySelector("button")).toBe(button);
  });

  it("does not need the comments of the template in the HTML of the server", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let clicks = 0;
    class Box extends JodsElement {
      static hydrate = true;
      render() {
        return html`<div><!-- tpl-note --><button @click=${() => clicks++}>Go</button></div>`;
      }
    }
    const tag = uniqueName("hy-miss-cmt");
    define(tag, Box);
    const el = document.createElement(tag);
    el.innerHTML = `<div><button>Go</button></div>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    expect(el.querySelector("button")).toBe(button);
    button.click();
    await tick();
    expect(clicks).toBe(1);
    expect(warn.mock.calls.map((c) => String(c[0])).filter((t) => !t.includes("does nothing"))).toEqual([]);
  });

  it("jods/html draws anew, only jods/html/hydrate takes over what is there", async () => {
    const count = store({ n: 0 });
    class Counter extends JodsElement {
      static hydrate = true;
      render() {
        return plainHtml`<button @click=${() => count.n++}>${count.n}</button>`;
      }
    }
    const tag = uniqueName("hy-plain");
    define(tag, Counter);
    const el = document.createElement(tag);
    el.innerHTML = `<button>0</button>`;
    const button = el.querySelector("button") as HTMLButtonElement;
    document.body.appendChild(el);

    expect(el.querySelector("button")).not.toBe(button);
    el.querySelector("button")!.click();
    await tick();
    expect(count.n).toBe(1);
    expect(el.innerHTML).toBe("<button>1</button>");
  });
});
