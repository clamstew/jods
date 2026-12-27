/**
 * Dream: Light DOM authored children / slots without Shadow DOM.
 * Shape A — docs recipe (manual capture in build).
 * Shape B — built-in `this.content`.
 * Shape C — `<slot>` / `<slot name>` fill after paint.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { html as hydrateHtml } from "../../html/hydrate";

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

describe("hunch: Light DOM paint destroys authored children when unused", () => {
  it("replaces authored markup when render() returns html without projecting it", () => {
    class Card extends JodsElement {
      static props = { title: "" };
      render({ title }: Card) {
        return html`<h2>${title}</h2><div class="body"></div>`;
      }
    }
    const tag = uniqueName("hunch-wipe");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.setAttribute("title", "Hi");
    el.innerHTML = `<p class="authored">Body text <a href="/x">link</a></p>`;
    const authored = el.querySelector("p.authored")!;
    document.body.appendChild(el);

    expect(el.querySelector("p.authored")).toBeNull();
    expect(authored.isConnected).toBe(false);
    expect(el.querySelector("h2")!.textContent).toBe("Hi");
    // Captured for Shape B even when unused in the template.
    expect(el.content).toContain(authored);
  });

  it("leaves native <slot> inert in Light DOM (no projection without fill)", () => {
    // A bare <slot> in Light DOM is ordinary HTML; without Shape C fill it does nothing.
    const host = document.createElement("div");
    host.innerHTML = `<slot></slot><p class="kid">x</p>`;
    expect(host.querySelector("slot")!.childNodes.length).toBe(0);
    expect(host.querySelector("p.kid")).not.toBeNull();
  });
});

describe("Shape A — docs recipe: capture in build(), interpolate", () => {
  it("keeps authored node identity across store-driven re-renders", async () => {
    const s = store({ n: 0 });
    // Recipe without relying on built-in `content` (0 B if Clay ships docs only).
    class Card extends JodsElement {
      kids!: Node[];
      build() {
        this.kids = Array.from(this.childNodes);
      }
      render() {
        return html`<b>${s.n}</b><div class="body">${this.kids}</div>`;
      }
    }
    const tag = uniqueName("shape-a");
    Card.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = `<p class="authored">hello <input value="keep" /></p>`;
    const p = el.querySelector("p.authored")!;
    const input = el.querySelector("input") as HTMLInputElement;
    input.value = "typed";
    document.body.appendChild(el);

    expect(el.querySelector("p.authored")).toBe(p);
    expect(input.value).toBe("typed");
    s.n = 1;
    await tick();
    expect(el.querySelector("b")!.textContent).toBe("1");
    expect(el.querySelector("p.authored")).toBe(p);
    expect(input.value).toBe("typed");
  });
});

describe("Shape B — built-in this.content", () => {
  it("captures authored children and projects them via ${this.content}", async () => {
    const s = store({ open: true });
    class Card extends JodsElement {
      static props = { title: "Hi" };
      render({ title }: Card) {
        return s.open
          ? html`<h2>${title}</h2><div class="body">${this.content}</div>`
          : html`<h2>${title}</h2>`;
      }
    }
    const tag = uniqueName("shape-b");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.innerHTML = `<p class="authored">Body <a href="/x">link</a></p>`;
    const p = el.querySelector("p.authored")!;
    document.body.appendChild(el);

    expect(el.querySelector(".body p.authored")).toBe(p);
    expect(p.querySelector("a")!.getAttribute("href")).toBe("/x");

    s.open = false;
    await tick();
    expect(el.querySelector(".body")).toBeNull();
    expect(p.isConnected).toBe(false);
    expect(el.content[0]).toBe(p);

    s.open = true;
    await tick();
    expect(el.querySelector(".body p.authored")).toBe(p);
  });

  it("preserves typed input value across store re-renders", async () => {
    const s = store({ n: 0 });
    class Card extends JodsElement {
      render() {
        return html`<span class="n">${s.n}</span><div>${this.content}</div>`;
      }
    }
    const tag = uniqueName("shape-b-input");
    Card.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = `<label>Name <input class="field" /></label>`;
    const input = el.querySelector("input.field") as HTMLInputElement;
    document.body.appendChild(el);
    input.focus();
    input.value = "Ada";
    s.n = 2;
    await tick();
    expect(el.querySelector(".n")!.textContent).toBe("2");
    expect(el.querySelector("input.field")).toBe(input);
    expect(input.value).toBe("Ada");
  });

  it("does not capture when static shadow = true (native slots keep light children)", () => {
    class Card extends JodsElement {
      static shadow = true;
      render() {
        return html`<slot></slot>`;
      }
    }
    const tag = uniqueName("shape-b-shadow");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.innerHTML = `<p class="authored">in light</p>`;
    const p = el.querySelector("p.authored")!;
    document.body.appendChild(el);
    expect(el.content).toEqual([]);
    expect(el.querySelector("p.authored")).toBe(p);
    expect(el.shadowRoot!.querySelector("slot")).not.toBeNull();
  });

  it("skips capture when static hydrate adopts server HTML", () => {
    const s = store({ t: "Hi" });
    class Card extends JodsElement {
      static hydrate = true;
      render() {
        return hydrateHtml`<h2>${s.t}</h2><p class="body">x</p>`;
      }
    }
    const tag = uniqueName("shape-b-hy");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.innerHTML = `<h2>Hi</h2><p class="body">x</p>`;
    const h2 = el.querySelector("h2")!;
    document.body.appendChild(el);
    expect(el.content).toEqual([]);
    expect(el.querySelector("h2")).toBe(h2);
  });

  it("does not pick up children appended after first connect", async () => {
    class Card extends JodsElement {
      render() {
        return html`<div class="body">${this.content}</div>`;
      }
    }
    const tag = uniqueName("shape-b-late");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.innerHTML = `<p class="early">a</p>`;
    document.body.appendChild(el);
    const late = document.createElement("p");
    late.className = "late";
    late.textContent = "b";
    el.appendChild(late);
    await tick();
    expect(el.querySelector(".early")).not.toBeNull();
    expect(el.querySelector(".late")).toBe(late);
    expect(el.content.some((n) => (n as Element).classList?.contains("late"))).toBe(
      false
    );
  });

  it("keeps the same content array across host reconnect", () => {
    class Card extends JodsElement {
      render() {
        return html`<div>${this.content}</div>`;
      }
    }
    const tag = uniqueName("shape-b-re");
    Card.define(tag);
    const el = document.createElement(tag) as InstanceType<typeof Card>;
    el.innerHTML = `<p class="authored">x</p>`;
    const p = el.querySelector("p.authored")!;
    document.body.appendChild(el);
    const snap = el.content;
    expect(snap[0]).toBe(p);
    el.remove();
    document.body.appendChild(el);
    expect(el.content).toBe(snap);
    expect(el.querySelector("p.authored")).toBe(p);
  });
});

describe("Shape C — Light DOM <slot> emulation", () => {
  it("moves authored children into default <slot>", async () => {
    const s = store({ n: 0 });
    class Card extends JodsElement {
      static props = { title: "Hi" };
      render({ title }: Card) {
        return html`<h2>${title}</h2><div class="body"><slot></slot></div><i>${s.n}</i>`;
      }
    }
    const tag = uniqueName("shape-c");
    Card.define(tag);
    const el = document.createElement(tag);
    el.setAttribute("title", "Hi");
    el.innerHTML = `<p class="authored">Body text <a href="/x">link</a></p>`;
    const p = el.querySelector("p.authored")!;
    document.body.appendChild(el);

    expect(el.querySelector("slot p.authored")).toBe(p);
    expect(p.querySelector("a")!.getAttribute("href")).toBe("/x");
    s.n = 1;
    await tick();
    expect(el.querySelector("i")!.textContent).toBe("1");
    expect(el.querySelector("slot p.authored")).toBe(p);
  });

  it("supports named slots via slot= attribute", () => {
    class Card extends JodsElement {
      render() {
        return html`<header><slot name="header"></slot></header><slot></slot>`;
      }
    }
    const tag = uniqueName("shape-c-named");
    Card.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = `<h1 slot="header">Title</h1><p class="body">Body</p>`;
    const h1 = el.querySelector("h1")!;
    const p = el.querySelector("p.body")!;
    document.body.appendChild(el);
    expect(el.querySelector("header slot")!.firstChild).toBe(h1);
    expect(el.querySelector("header + slot")!.firstChild).toBe(p);
  });

  it("leaves slot fallback when nothing is assigned", () => {
    class Card extends JodsElement {
      render() {
        return html`<slot><span class="fb">fallback</span></slot>`;
      }
    }
    const tag = uniqueName("shape-c-fb");
    Card.define(tag);
    const el = document.createElement(tag);
    document.body.appendChild(el);
    expect(el.querySelector("span.fb")!.textContent).toBe("fallback");
  });

  it("re-inserts into slot after conditional removal", async () => {
    const s = store({ show: true });
    class Card extends JodsElement {
      render() {
        return s.show
          ? html`<div class="wrap"><slot></slot></div>`
          : html`<div class="empty"></div>`;
      }
    }
    const tag = uniqueName("shape-c-cond");
    Card.define(tag);
    const el = document.createElement(tag);
    el.innerHTML = `<p class="authored">x</p>`;
    const p = el.querySelector("p.authored")!;
    document.body.appendChild(el);
    expect(el.querySelector("slot")!.firstChild).toBe(p);

    s.show = false;
    await tick();
    expect(el.querySelector("slot")).toBeNull();
    expect(p.isConnected).toBe(false);

    s.show = true;
    await tick();
    expect(el.querySelector("slot")!.firstChild).toBe(p);
  });

});

describe("#603 interaction with Light DOM content move", () => {
  it("parent still re-draws when a slotted child's onconnect reads a store (same class as #603)", async () => {
    const state = store({ x: 1 });
    let parentDraws = 0;
    const childTag = uniqueName("c603-child");
    class Child extends JodsElement {
      onconnect() {
        void state.x;
      }
    }
    Child.define(childTag);

    class Parent extends JodsElement {
      render() {
        parentDraws++;
        return html`<div class="body">${this.content}</div>`;
      }
    }
    const parentTag = uniqueName("c603-parent");
    Parent.define(parentTag);

    const el = document.createElement(parentTag);
    el.innerHTML = `<${childTag}></${childTag}>`;
    document.body.appendChild(el);
    const afterMount = parentDraws;
    expect(afterMount).toBeGreaterThanOrEqual(1);

    state.x = 2;
    await tick();
    // Same over-tracking class as #603: moving authored CE children during paint
    // still connects them inside the parent's watch(). Not made worse than template children.
    expect(parentDraws).toBeGreaterThan(afterMount);
  });
});
