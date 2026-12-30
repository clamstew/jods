// define() with a function: a component without a class, for what shows something
import { afterEach, describe, expect, it, vi } from "vitest";
import { define, JodsElement } from "../../element";
import { html } from "../../html";
import { flush, store } from "../../index";

type User = { name: string };
let n = 0;
const name = () => "fn-el-" + ++n;
/** Puts it into the page, as HTML so that attributes work too. */
const page = (code: string) => {
  document.body.innerHTML = code;
  return document.body.firstElementChild as any;
};
afterEach(() => void (document.body.innerHTML = ""));

describe("define(name, render)", () => {
  it("shows what it returns, and again when something that it read changed", () => {
    const s = store({ count: 0, other: 0 }), tag = name(), render = vi.fn(() => html`<button @click=${() => s.count++}>${s.count}</button>`);
    define(tag, render);
    const el = page(`<${tag}></${tag}>`), button = el.querySelector("button");
    expect(el).toBeInstanceOf(JodsElement);
    expect(button.textContent).toBe("0");
    button.click();
    button.click();
    flush();
    expect(button.textContent).toBe("2");
    expect(render).toHaveBeenCalledTimes(2);
    s.other++;
    flush();
    expect(render).toHaveBeenCalledTimes(2);
  });

  it("gets the element", () => {
    const tag = name();
    define(tag, (el) => html`<button @click=${() => el.dispatchEvent(new CustomEvent("done", { bubbles: true }))}>x</button>`);
    const el = page(`<${tag}></${tag}>`), heard = vi.fn();
    document.body.addEventListener("done", heard, { once: true });
    el.querySelector("button").click();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("takes a function that has a name, and `null` for nothing", () => {
    const s = store({ open: false }), tag = name();
    function App() {
      return s.open ? html`<p>open</p>` : null;
    }
    define(tag, App);
    const el = page(`<${tag}></${tag}>`);
    expect(el.innerHTML).toBe("");
    s.open = true;
    flush();
    expect(el.textContent).toBe("open");
    s.open = false;
    flush();
    expect(el.textContent).toBe("");
  });

  it("stops when it leaves the page, and goes on when it is back", () => {
    const s = store({ count: 0 }), tag = name(), render = vi.fn(() => html`${s.count}`);
    define(tag, render);
    const el = page(`<${tag}></${tag}>`);
    el.remove();
    s.count = 5;
    flush();
    expect(render).toHaveBeenCalledTimes(1);
    document.body.append(el);
    expect(el.textContent).toBe("5");
  });
});

describe("define(name, props, render)", () => {
  it("props are attributes and properties, each element has its own", () => {
    const tag = name();
    define(tag, { user: null as User | null, size: 40, firstName: "", open: false }, ({ user, size, firstName, open }) => html`<b width=${size + 1}>${user?.name} ${firstName} ${open ? "open" : "closed"}</b>`);
    const el = page(`<${tag} size="64" first-name="Pip" open></${tag}><${tag}></${tag}>`), other = el.nextElementSibling as any;
    expect([el.innerHTML.includes('width="65"'), el.textContent.trim()]).toEqual([true, "Pip open"]);
    expect([other.innerHTML.includes('width="41"'), other.textContent.trim()]).toEqual([true, "closed"]);
    el.user = { name: "Dewey" };
    el.size = 10;
    el.removeAttribute("open");
    flush();
    expect([el.innerHTML.includes('width="11"'), el.textContent]).toEqual([true, "Dewey Pip closed"]);
    expect([el.size, other.size, other.user]).toEqual([10, 40, null]);
  });

  it("gets a prop that was set before define()", () => {
    const tag = name(), el = page(`<${tag}></${tag}>`);
    el.user = { name: "Early" };
    define(tag, { user: null as User | null }, ({ user }) => html`${user?.name}`);
    customElements.upgrade(el);
    expect(el.textContent).toBe("Early");
  });

  it("works in a template of another one", () => {
    const row = name(), list = name(), s = store({ users: [{ name: "a" }, { name: "b" }] });
    define(row, { user: null as User | null }, ({ user }) => html`<i>${user?.name}</i>`);
    // The name of an element cannot be a value, so these templates are made here
    const view = new Function("html", "s", `return () => html\`\${s.users.map((user) => html\`<${row} .user=\${user}></${row}>\`)}\``)(html, s);
    define(list, view);
    const el = page(`<${list}></${list}>`);
    expect(el.textContent).toBe("ab");
    s.users[0].name = "z";
    s.users.push({ name: "c" });
    flush();
    expect(el.textContent).toBe("zbc");
  });
});

describe("the rest of define() stays", () => {
  it("a class, one that is no JodsElement, and a name that is taken", () => {
    const [a, b] = [name(), name()];
    class A extends JodsElement {
      static props = { size: 1 };
      declare size: number;
      render() {
        return html`${this.size}`;
      }
    }
    class B extends HTMLElement {
      connectedCallback() {
        this.textContent = "plain";
      }
    }
    define(a, A);
    define(b, B);
    define(a, () => html`other`);
    expect(page(`<${a} size="7"></${a}>`).textContent).toBe("7");
    expect(page(`<${b}></${b}>`).textContent).toBe("plain");
    expect(customElements.get(b)).toBe(B);
  });
});

describe("on a server without custom elements", () => {
  it("does nothing", () => {
    vi.stubGlobal("customElements", undefined);
    define(name(), () => html``);
    define(name(), { size: 1 }, () => html``);
    class A extends JodsElement {}
    define(name(), A);
    expect(A.define(name())).toBe(A);
    vi.unstubAllGlobals();
  });
});

// Only for the type check
export const types = () => {
  define("t-a", () => html``);
  define("t-b", (el) => html`${el.isConnected}${el.signal.aborted}`);
  define("t-c", { user: null as User | null, size: 40 }, ({ user, size, isConnected }) => html`${user?.name}${size.toFixed()}${isConnected}`);
  define("t-d", class extends JodsElement {});
  define("t-e", class extends HTMLElement {});
  // @ts-expect-error a prop that is not there
  define("t-f", { size: 40 }, ({ colour }) => html`${colour}`);
  // @ts-expect-error a text is no template
  define("t-g", () => "text");
  // @ts-expect-error the props come before the function
  define("t-h", () => html``, { size: 40 });
};
