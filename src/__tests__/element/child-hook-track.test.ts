/**
 * #603: a parent must not draw again for a value that only a child read in
 * build(), onconnect(), or ondisconnect(). Parent template reads during
 * render() / mounting still count, including after a child is constructed,
 * and a child's render() still tracks its own reads.
 *
 * A subclass constructor() body runs after super() returns. JavaScript has no
 * hook at that exit, and wrapping the registered constructor breaks `new Child()`
 * under the Custom Elements spec. Those constructor reads are intentionally not
 * untracked here: put setup reads in build() or onconnect().
 */
import { afterEach, expect, it } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { h } from "../../h";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));
const RENDER = Symbol.for("jods.render");

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

/** `html` needs a real TemplateStringsArray; tag names here are unique per test. */
function htmlTag(tag: string) {
  const strings = Object.assign([`<${tag}></${tag}>`], {
    raw: [`<${tag}></${tag}>`],
  }) as TemplateStringsArray;
  return html(strings);
}

function htmlChildThenTitle(tag: string, title: unknown) {
  const strings = Object.assign(["", "", ""], { raw: ["", "", ""] }) as TemplateStringsArray;
  return html(strings, h(tag), title);
}

afterEach(() => {
  document.body.replaceChildren();
});

it("does not redraw the parent when only the child build() read the value", async () => {
  const state = store({ x: 1 });
  const childTag = uniqueName("hook-build-c");
  const parentTag = uniqueName("hook-build-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    build() {
      void state.x;
    }
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      return htmlTag(childTag);
    }
  }
  Parent.define(parentTag);
  document.body.append(document.createElement(parentTag));
  flush();
  expect(parentDraws).toBe(1);

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(1);
});

it("does not redraw the parent when only the child onconnect() read the value", async () => {
  const state = store({ x: 1 });
  const childTag = uniqueName("hook-conn-c");
  const parentTag = uniqueName("hook-conn-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    onconnect() {
      void state.x;
    }
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      return htmlTag(childTag);
    }
  }
  Parent.define(parentTag);
  document.body.append(document.createElement(parentTag));
  flush();
  expect(parentDraws).toBe(1);

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(1);
});

it("does not redraw the parent when only the child ondisconnect() read the value", async () => {
  const state = store({ x: 1, show: true });
  const childTag = uniqueName("hook-disc-c");
  const parentTag = uniqueName("hook-disc-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    ondisconnect() {
      void state.x;
    }
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      return state.show ? htmlTag(childTag) : html`<span>gone</span>`;
    }
  }
  Parent.define(parentTag);
  document.body.append(document.createElement(parentTag));
  flush();
  expect(parentDraws).toBe(1);

  state.show = false;
  await tick();
  expect(parentDraws).toBe(2);
  expect(document.querySelector(childTag)).toBeNull();

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(2);
});

it("still redraws the parent for h() reads after a child is constructed", async () => {
  const state = store({ title: 1 });
  const childTag = uniqueName("hook-h-c");
  const parentTag = uniqueName("hook-h-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      return h("div", null, h(childTag), state.title);
    }
  }
  Parent.define(parentTag);
  const parent = document.createElement(parentTag);
  document.body.append(parent);
  flush();
  expect(parentDraws).toBe(1);
  expect(parent.querySelector("div")!.textContent).toContain("1");

  state.title = 2;
  await tick();
  expect(parentDraws).toBe(2);
  expect(parent.querySelector("div")!.textContent).toContain("2");
});

it("still redraws the parent for a store read after document.createElement(child)", async () => {
  const state = store({ title: 1 });
  const childTag = uniqueName("hook-ce-c");
  const parentTag = uniqueName("hook-ce-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      const child = document.createElement(childTag);
      const title = state.title;
      return {
        [RENDER](root: ParentNode) {
          root.replaceChildren(h("b", null, String(title)), child);
        },
      };
    }
  }
  Parent.define(parentTag);
  const parent = document.createElement(parentTag);
  document.body.append(parent);
  flush();
  expect(parentDraws).toBe(1);
  expect(parent.querySelector("b")!.textContent).toBe("1");

  state.title = 2;
  await tick();
  expect(parentDraws).toBe(2);
  expect(parent.querySelector("b")!.textContent).toBe("2");
});

it("still redraws the parent for html reads after a child hole is constructed", async () => {
  const state = store({ title: 1 });
  const childTag = uniqueName("hook-html-c");
  const parentTag = uniqueName("hook-html-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      return htmlChildThenTitle(childTag, state.title);
    }
  }
  Parent.define(parentTag);
  const parent = document.createElement(parentTag);
  document.body.append(parent);
  flush();
  expect(parentDraws).toBe(1);
  expect(parent.textContent).toContain("1");

  state.title = 2;
  await tick();
  expect(parentDraws).toBe(2);
  expect(parent.textContent).toContain("2");
});

it("does not corrupt later tracking when render() throws after constructing a child", async () => {
  const state = store({ other: 1 });
  const childTag = uniqueName("hook-throw-c");
  const parentTag = uniqueName("hook-throw-p");
  const laterTag = uniqueName("hook-throw-l");
  let laterDraws = 0;

  class Child extends JodsElement {
    render() {
      return html`<i>c</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      document.createElement(childTag);
      throw new Error("boom");
    }
  }
  Parent.define(parentTag);

  class Later extends JodsElement {
    render() {
      laterDraws++;
      return html`<i>${state.other}</i>`;
    }
  }
  Later.define(laterTag);

  const error = console.error;
  console.error = () => {};
  try {
    document.body.append(document.createElement(parentTag));
  } finally {
    console.error = error;
  }

  document.body.append(document.createElement(laterTag));
  flush();
  expect(laterDraws).toBe(1);
  expect(document.querySelector(laterTag)!.textContent).toBe("1");

  state.other = 2;
  await tick();
  expect(laterDraws).toBe(2);
  expect(document.querySelector(laterTag)!.textContent).toBe("2");
});

it("still redraws the parent for its own template reads, including during mount, and the child still tracks render()", async () => {
  const state = store({ p: 1, m: 1, c: 1, x: 1 });
  const childTag = uniqueName("hook-reg-c");
  const parentTag = uniqueName("hook-reg-p");
  let parentDraws = 0;
  let childDraws = 0;

  class Child extends JodsElement {
    onconnect() {
      void state.x;
    }
    render() {
      childDraws++;
      return html`<i>${state.c}</i>`;
    }
  }
  Child.define(childTag);

  class Parent extends JodsElement {
    render() {
      parentDraws++;
      const label = state.p;
      return {
        [RENDER](root: ParentNode) {
          const mount = state.m;
          const child = document.createElement(childTag);
          root.replaceChildren(h("b", null, `${label}:${mount}`), child);
        },
      };
    }
  }
  Parent.define(parentTag);
  const parent = document.createElement(parentTag);
  document.body.append(parent);
  flush();
  expect(parentDraws).toBe(1);
  expect(childDraws).toBe(1);
  expect(parent.querySelector("b")!.textContent).toBe("1:1");
  expect(parent.querySelector("i")!.textContent).toBe("1");

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(1);
  expect(childDraws).toBe(1);

  state.c = 2;
  await tick();
  expect(childDraws).toBe(2);
  expect(parent.querySelector("i")!.textContent).toBe("2");
  expect(parentDraws).toBe(1);

  state.p = 2;
  await tick();
  expect(parentDraws).toBe(2);
  expect(parent.querySelector("b")!.textContent).toBe("2:1");

  state.m = 2;
  await tick();
  expect(parentDraws).toBe(3);
  expect(parent.querySelector("b")!.textContent).toBe("2:2");
});
