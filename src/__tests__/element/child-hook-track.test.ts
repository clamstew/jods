/**
 * #603: a parent must not draw again for a value that only a child read in
 * constructor(), build(), onconnect(), or ondisconnect(). Parent template
 * reads during render() / mounting still count, and a child's render() still
 * tracks its own reads.
 */
import { afterEach, expect, it } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { h } from "../../h";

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

afterEach(() => {
  document.body.replaceChildren();
});

it("does not redraw the parent when only the child constructor() read the value", async () => {
  const state = store({ x: 1 });
  const childTag = uniqueName("hook-ctor-c");
  const parentTag = uniqueName("hook-ctor-p");
  let parentDraws = 0;

  class Child extends JodsElement {
    constructor() {
      super();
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
  expect(parentDraws).toBe(1);
  expect(document.querySelector(childTag)).toBeTruthy();

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(1);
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
  expect(parentDraws).toBe(1);

  state.show = false;
  await tick();
  expect(parentDraws).toBe(2);
  expect(document.querySelector(childTag)).toBeNull();

  state.x = 2;
  await tick();
  expect(parentDraws).toBe(2);
});

it("does not redraw the parent when the child constructor() ran from h(), new, or innerHTML", async () => {
  const state = store({ x: 1 });
  const childTag = uniqueName("hook-ctor-alt-c");
  const parentTag = uniqueName("hook-ctor-alt-p");
  let parentDraws = 0;
  let mode: "h" | "new" | "html" = "h";

  class Child extends JodsElement {
    constructor() {
      super();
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
      if (mode === "h") return h(childTag);
      if (mode === "new") return new Child();
      return {
        [RENDER](root: ParentNode) {
          (root as HTMLElement).innerHTML = `<${childTag}></${childTag}>`;
        },
      };
    }
  }
  Parent.define(parentTag);

  for (const next of ["h", "new", "html"] as const) {
    mode = next;
    parentDraws = 0;
    document.body.replaceChildren();
    document.body.append(document.createElement(parentTag));
    expect(parentDraws).toBe(1);
    state.x++;
    await tick();
    expect(parentDraws, next).toBe(1);
  }
});

it("still redraws the parent for its own template reads, including during mount, and the child still tracks render()", async () => {
  const state = store({ p: 1, m: 1, a: 1, c: 1, x: 1 });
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
      const child = new Child();
      return {
        [RENDER](root: ParentNode) {
          const mount = state.m;
          document.createElement(childTag);
          root.replaceChildren(h("b", null, `${label}:${mount}`), child);
          void state.a;
        },
      };
    }
  }
  Parent.define(parentTag);
  const parent = document.createElement(parentTag);
  document.body.append(parent);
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

  state.a = 2;
  await tick();
  expect(parentDraws).toBe(4);
});
