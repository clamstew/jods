/**
 * Dream (cursor/dream-wc-own-fields): plain class fields are reactive state.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html } from "../../html";

const tick = () => new Promise<void>((r) => setTimeout(r));
let uid = 0;
const name = (p: string) => p + "-" + ++uid;
beforeEach(() => { document.body.innerHTML = ""; });

describe("own class fields are reactive", () => {
  it("re-renders after this.open = !this.open (Lit @state style)", async () => {
    let renders = 0;
    class XToggle extends JodsElement {
      open = false;
      render() { renders++; return html`<button @click=${() => (this.open = !this.open)}>${this.open ? "Hide" : "Show"}</button>`; }
    }
    XToggle.define(name("x-toggle"));
    const el = new XToggle(); document.body.append(el);
    expect(el.textContent).toBe("Show");
    el.querySelector("button")!.click(); await tick();
    expect(el.textContent).toBe("Hide");
    expect(renders).toBe(2);
  });

  it("nested arrays and objects mutate in place like a store", async () => {
    class XList extends JodsElement {
      items: string[] = [];
      draft = { text: "" };
      render() { return html`<p>${this.items.join(",")}|${this.draft.text}</p>`; }
    }
    XList.define(name("x-list"));
    const el = new XList(); document.body.append(el);
    el.items.push("a"); el.draft.text = "hi"; await tick();
    expect(el.textContent).toBe("a|hi");
  });

  it("a write to a field render() never read does not render", async () => {
    let renders = 0;
    class XTimer extends JodsElement {
      count = 0; timer = 0;
      render() { renders++; return html`${this.count}`; }
    }
    XTimer.define(name("x-timer"));
    const el = new XTimer(); document.body.append(el);
    el.timer = 42; await tick();
    expect(renders).toBe(1);
    el.count = 1; await tick();
    expect(renders).toBe(2); expect(el.textContent).toBe("1");
  });

  it("leaves functions, _private, #private, store fields and DOM nodes alone", async () => {
    const shared = store({ n: 1 });
    const node = document.createElement("i");
    class XMix extends JodsElement {
      #secret = 1; _cache = { a: 1 }; state = shared; node = node;
      onClick = () => this.#secret++;
      render() { return html`${this.state.n}`; }
    }
    XMix.define(name("x-mix"));
    const el = new XMix(); document.body.append(el);
    expect(el.state).toBe(shared);
    expect(el.node).toBe(node);
    expect(Object.getOwnPropertyDescriptor(el, "onClick")!.value).toBeTypeOf("function");
    expect(Object.getOwnPropertyDescriptor(el, "_cache")!.value).toEqual({ a: 1 });
    shared.n = 2; await tick();
    expect(el.textContent).toBe("2");
  });

  it("documented state = store({...}) recipe still works", async () => {
    class XCounter extends JodsElement {
      state = store({ count: 0 });
      render({ state }: XCounter) { return html`${state.count}`; }
    }
    XCounter.define(name("x-counter"));
    const el = new XCounter(); document.body.append(el);
    el.state.count++; await tick();
    expect(el.textContent).toBe("1");
  });

  it("static props still win and stay attributes", async () => {
    class XProp extends JodsElement {
      static props = { label: "a" };
      declare label: string;
      n = 0;
      render() { return html`${this.label}${this.n}`; }
    }
    XProp.define(name("x-prop"));
    const el = new XProp(); el.setAttribute("label", "b"); document.body.append(el);
    expect(el.textContent).toBe("b0");
    el.n = 3; el.label = "c"; await tick();
    expect(el.textContent).toBe("c3");
  });

  it("survives disconnect and reconnect without re-wrapping", async () => {
    class XRe extends JodsElement {
      n = 0;
      render() { return html`${this.n}`; }
    }
    XRe.define(name("x-re"));
    const el = new XRe(); document.body.append(el);
    el.remove(); el.n = 5; document.body.append(el);
    expect(el.textContent).toBe("5");
    el.n = 6; await tick();
    expect(el.textContent).toBe("6");
  });
});
