import { describe, it, expect, vi, afterEach } from "vitest";
import { store, computed } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";
import { JodsElement } from "../../element";
import { html, render } from "../../html";

let n = 0;
const make = (draw: (el: any) => any, more: any = {}) => {
  const log = { draws: 0 };
  class X extends JodsElement {
    render() {
      log.draws++;
      return draw(this);
    }
  }
  Object.assign(X.prototype, more);
  X.define("hole-test-" + ++n);
  const el: any = document.createElement("hole-test-" + n);
  document.body.append(el);
  return { el, log, text: () => el.textContent.replace(/\s+/g, " ").trim() };
};
const tick = async () => { await 0; await 0; await 0; };
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

describe("a function in a hole", () => {
  it("shows its result, and a change draws only that text", async () => {
    const s = store({ rows: [{ id: 1, label: "a" }, { id: 2, label: "b" }] });
    const calls: number[] = [];
    const { el, log } = make(() => html`<ul>${s.rows.map((row) => html`<li key=${row.id}>${() => (calls.push(row.id), row.label)}</li>`)}</ul>`);
    const li = [...el.querySelectorAll("li")], text = li[1].firstChild;
    expect(li.map((x: any) => x.textContent)).toEqual(["a", "b"]);
    s.rows[1].label = "c";
    await tick();
    expect(li.map((x: any) => x.textContent)).toEqual(["a", "c"]);
    expect(li[1].firstChild).toBe(text);
    expect(log.draws).toBe(1);
    expect(calls).toEqual([1, 2, 2]);
  });

  it("works in an attribute, a part of one, a boolean one, and the value of a field", async () => {
    const s = store({ on: 1, name: "x" });
    const { el, log } = make(() => html`<i class=${() => (s.on === 1 ? "on" : null)} title="row ${() => s.on} of ${3}" ?hidden=${() => s.on > 1}></i><input value=${() => s.name}><input .value=${() => s.name}>`);
    const i = el.querySelector("i"), [a, b] = el.querySelectorAll("input");
    expect(i.outerHTML).toBe('<i class="on" title="row 1 of 3"></i>');
    expect([a.value, b.value]).toEqual(["x", "x"]);
    s.on = 2;
    s.name = "y";
    await tick();
    expect(i.outerHTML).toBe('<i title="row 2 of 3" hidden=""></i>');
    expect([a.value, b.value]).toEqual(["y", "y"]);
    a.value = "typed";
    s.name = "z";
    await tick();
    expect(a.value).toBe("typed");
    expect(log.draws).toBe(1);
  });

  it("leaves functions for events and properties alone", () => {
    const fn = vi.fn(() => 1);
    const { el } = make(() => html`<b @click=${fn} .pick=${fn} onfocus=${fn} onBlur="${fn}"></b>`);
    const b = el.querySelector("b");
    expect(b.pick).toBe(fn);
    expect(fn).not.toHaveBeenCalled();
    b.click();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("takes the function of the last drawing", async () => {
    const s = store({ n: 1, at: 0, rows: [{ v: "a" }, { v: "b" }] });
    const { text, el } = make((el) => { const row = s.rows[s.at], own = el.own; return html`<p>${() => row.v}${() => own}</p>`; });
    el.own = "!";
    s.at = 1;
    await tick();
    expect(text()).toBe("b!");
    s.rows[0].v = "x";
    s.rows[1].v = "y";
    await tick();
    expect(text()).toBe("y!");
    el.own = "?";
    el.update();
    await tick();
    expect(text()).toBe("y?");
  });

  it("can change between a function and a value", async () => {
    const s = store({ live: true, n: 1 });
    const { text, log } = make(() => html`<p class=${s.live ? () => "a" + s.n : "b"}>${s.live ? () => s.n : "off"}</p>`);
    expect(text()).toBe("1");
    s.live = false;
    await tick();
    expect(text()).toBe("off");
    s.n = 2;
    await tick();
    expect(log.draws).toBe(2);
    s.live = true;
    await tick();
    expect(text()).toBe("2");
    s.n = 3;
    await tick();
    expect(text()).toBe("3");
    expect(log.draws).toBe(3);
  });

  it("can give html, a list, a node or nothing", async () => {
    const s = store({ rows: [1, 2, 3], show: "list" as string, n: 1 }), node = document.createElement("hr");
    const { el, log, text } = make(() => html`<p>${() => (s.show === "list" ? s.rows.map((x) => html`<i key=${x}>${x}:${() => s.n}</i>`) : s.show === "node" ? node : s.show === "html" ? html`<b>${() => s.n}</b>` : null)}</p>`);
    expect(text()).toBe("1:12:13:1");
    const [one] = el.querySelectorAll("i");
    s.rows.reverse();
    s.n = 5;
    await tick();
    expect(text()).toBe("3:52:51:5");
    expect(el.querySelectorAll("i")[2]).toBe(one);
    s.show = "node";
    await tick();
    expect(el.querySelector("p").innerHTML).toBe("<hr>");
    s.show = "html";
    await tick();
    expect(text()).toBe("5");
    s.n = 6;
    await tick();
    expect(text()).toBe("6");
    s.show = "";
    await tick();
    expect(text()).toBe("");
    expect(log.draws).toBe(1);
  });

  it("asks the outer function first, so an inner one never sees what is gone", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = store({ user: { name: "Ann" } as any });
    const { text } = make(() => html`<p>${() => s.user && html`<b>${() => s.user.name}</b>`}</p>`);
    const b = make(() => (s.user ? html`<b>${() => s.user.name}</b>` : html`<i>none</i>`));
    const c = make(() => (s.user ? html`<b>${() => s.user.name}</b>` : null));
    expect([text(), b.text(), c.text()]).toEqual(["Ann", "Ann", "Ann"]);
    s.user = null;
    await tick();
    expect([text(), b.text(), c.text()]).toEqual(["", "none", ""]);
    s.user = { name: "Bo" };
    await tick();
    expect([text(), b.text(), c.text()]).toEqual(["Bo", "Bo", "Bo"]);
    s.user.name = "Cy";
    await tick();
    expect([text(), b.text(), c.text()]).toEqual(["Cy", "Cy", "Cy"]);
    expect(error).not.toHaveBeenCalled();
  });

  it("stops when its row is removed, and moves with its key", async () => {
    const s = store({ rows: [1, 2, 3].map((id) => ({ id, label: "r" + id })), all: "" });
    const calls: string[] = [];
    const { text, log } = make(() => html`<ul>${s.rows.map((row) => html`<li key=${row.id}>${() => (calls.push(row.label), row.label + s.all)}</li>`)}</ul>`);
    const [one] = s.rows;
    s.rows.shift();
    await tick();
    calls.length = 0;
    one.label = "gone";
    s.all = "!";
    await tick();
    expect(calls).toEqual(["r2", "r3"]);
    s.rows.reverse();
    await tick();
    expect(text()).toBe("r3!r2!");
    s.rows[0].label = "x";
    await tick();
    expect(text()).toBe("x!r2!");
    s.rows.push(one);
    await tick();
    one.label = "back";
    await tick();
    expect(text()).toBe("x!r2!back!");
    expect(log.draws).toBe(4);
  });

  it("without keys a row is used again for another item", async () => {
    const s = store({ rows: ["a", "b", "c"].map((label) => ({ label })) });
    const { text } = make(() => html`<ul>${s.rows.map((row) => html`<li>${() => row.label}</li>`)}</ul>`);
    const [a, b] = s.rows;
    s.rows.shift();
    await tick();
    expect(text()).toBe("bc");
    a.label = "x";
    b.label = "y";
    await tick();
    expect(text()).toBe("yc");
  });

  it("an error stays in its template, and goes away with the next change", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = store({ bad: true, n: 1 });
    const { text, log, el } = make(() => html`${html`<p class="x ${1}">${() => { if (s.bad) throw new Error("no"); return "ok"; }}</p>`}${html`<p>${() => s.n}</p>`}`);
    expect(error).toHaveBeenCalledTimes(1);
    expect(text()).toBe("1");
    s.n = 2;
    await tick();
    expect(text()).toBe("2");
    s.bad = false;
    await tick();
    expect(text()).toBe("ok2");
    s.bad = true;
    s.n = 3;
    await tick();
    expect(text()).toBe("ok3");
    expect(el.querySelector("p").className).toBe("x 1");
    expect(error).toHaveBeenCalledTimes(2);
    expect(log.draws).toBe(1);
  });

  it("follows undo(), batch() and computed values", async () => {
    const s = store({ a: 1, b: 2, sum: computed((): number => s.a + s.b) } as any);
    const h = history(s);
    let calls = 0;
    const { text, log } = make(() => html`<p>${() => (calls++, s.sum)}</p>`);
    s.a = 5;
    await tick();
    expect(text()).toBe("7");
    h.undo();
    await tick();
    expect(text()).toBe("3");
    calls = 0;
    batch(s, () => { s.a = 2; s.b = 1; });
    await tick();
    expect(calls).toBeLessThan(2);
    batch(s, () => { s.a = 10; s.b = 10; });
    s.a = 11;
    await tick();
    expect(text()).toBe("21");
    expect(log.draws).toBe(1);
  });

  it("stops while the element is away, and is right when it comes back", async () => {
    const s = store({ n: 1 });
    let calls = 0;
    const fixed = html`<b>${() => (calls++, s.n)}</b>`; // the same result in each drawing
    const { el, text, log } = make(() => html`<p>${() => s.n}${fixed}</p>`);
    expect(text()).toBe("11");
    el.remove();
    calls = 0;
    s.n = 2;
    await tick();
    expect([text(), calls]).toEqual(["11", 0]);
    document.body.append(el);
    await tick();
    expect(text()).toBe("22");
    s.n = 3;
    await tick();
    expect(text()).toBe("33");
    expect(log.draws).toBe(2);
  });

  it("does not draw the element, also when it has `store` and reads nothing itself", async () => {
    const s = store({ user: { name: "a" }, other: 1 });
    const { text, log } = make(() => html`<p>${() => s.user.name}</p>`, { store: s });
    s.user.name = "b";
    await tick();
    expect(text()).toBe("b");
    s.other = 2;
    await tick();
    expect(log.draws).toBe(1);
    const b = make(() => html`<p>${s.user.name}${() => s.other}</p>`, { store: s });
    s.other = 3;
    await tick();
    expect(b.text()).toBe("b3");
    expect(b.log.draws).toBe(1);
    s.user.name = "c";
    await tick();
    expect(b.text()).toBe("c3");
    expect(b.log.draws).toBe(2);
  });

  it("onrender() runs after such a change too", async () => {
    const s = store({ n: 1 }), seen: string[] = [];
    make(() => html`<p>${() => s.n}</p>`, { onrender(this: any) { seen.push(this.textContent); } });
    s.n = 2;
    await tick();
    expect(seen).toEqual(["1", "2"]);
  });

  it("one that writes what it reads does not run for ever", async () => {
    const s = store({ n: 0, m: 0 });
    const { text } = make(() => html`<p>${() => ++s.n}</p><p>${() => s.m}</p>`);
    await tick();
    s.m = 1;
    await tick();
    expect(s.n).toBeLessThan(4);
    expect(text()).toContain("1");
  });

  it("render() outside of an element calls it", () => {
    const s = store({ n: 1 }), box = document.createElement("div");
    const end = s.subscribe(() => render(box, html`<p title=${() => s.n}>${() => s.n}</p>`));
    s.n = 2;
    expect(box.textContent).toBe("2");
    expect(box.querySelector("p")!.title).toBe("2");
    end();
  });

  it("a computed value in a hole works without calling it", async () => {
    const s = store({ n: 1 }), twice = computed(() => s.n * 2);
    const { text, log } = make(() => html`<p title=${twice}>${twice}</p>`);
    expect(text()).toBe("2");
    s.n = 2;
    await tick();
    expect([text(), log.draws]).toEqual(["4", 1]);
  });

  it("elements with properties named like ours", async () => {
    class P extends JodsElement { end = 5; c = 3; w = { x: 1 }; at = [1]; }
    P.define("hole-test-props");
    const s = store({ k: 1, n: 1, show: true });
    const { text, el } = make(() => (s.show ? html`<div><p key=${s.k} title=${() => s.n}><hole-test-props a=${() => s.n}></hole-test-props>${s.n > 1 ? null : document.createElement("hole-test-props")}${() => s.n}</p></div>` : html`<i>off</i>`));
    s.k = 2;
    s.n = 2;
    await tick();
    expect(text()).toBe("2");
    expect(el.querySelector("hole-test-props").getAttribute("a")).toBe("2");
    s.show = false;
    await tick();
    expect(text()).toBe("off");
  });

  it("a list that is not in a function stays as it is when the title next to it changes", async () => {
    const s = store({ title: "a", rows: [1, 2] });
    let rows = 0;
    const { text } = make(() => html`<h1>${() => s.title}</h1>${s.rows.map((x) => (rows++, html`<i>${x}</i>`))}`);
    s.title = "b";
    await tick();
    expect([text(), rows]).toEqual(["b12", 2]);
  });

  it("with `static hydrate` a change is seen before anything is drawn", async () => {
    const s = store({ title: "t", rows: [{ label: "a" }] });
    class H extends JodsElement {
      static hydrate = true;
      render() { return html`<h1 title=${() => s.title}>x</h1>${s.rows.map((row) => html`<p @click=${() => { throw new Error("called"); }}>${() => row.label}</p>`)}`; }
    }
    H.define("hole-test-hydrate");
    for (const change of [() => (s.rows[0].label = "b"), () => (s.title = "u")]) {
      const box = document.createElement("div");
      box.innerHTML = "<hole-test-hydrate><p>server</p></hole-test-hydrate>";
      document.body.append(box);
      expect(box.textContent).toBe("server");
      change();
      await tick();
      expect(box.textContent).toBe("xb");
      expect(box.querySelector("h1")!.title).toBe(s.title);
    }
  });

  it("a box outside of the element, which can leave the page and come back: the element draws it", async () => {
    const s = store({ n: 1 }), box = document.createElement("div");
    make(() => { render(box, html`<p>${() => s.n}</p>`); });
    for (const n of [2, 3, 4]) {
      if (n % 2) document.body.append(box);
      else box.remove();
      s.n = n;
      await tick();
      expect(box.textContent).toBe("" + n);
    }
  });

  it("a drawing of the element puts back what `.value` says, as without a function", async () => {
    const s = store({ q: "a", on: false, more: 1 });
    const { el } = make(() => html`<i>${s.more}</i>${html`<input .value=${s.q} class=${() => (s.on ? "on" : "")}>`}`);
    const input = el.querySelector("input");
    input.value = "typed";
    s.more = 2;
    await tick();
    expect(input.value).toBe("a");
    input.value = "typed";
    s.on = true;
    await tick();
    expect([input.value, input.className]).toEqual(["a", "on"]);
  });

  it("an element inside that is made again by key", async () => {
    const s = store({ k: 1, n: 1 });
    const { el, text, log } = make(() => html`<div><p key=${s.k} class=${() => "c" + s.n}>${() => html`<b>${() => s.n}</b>`}</p></div>`);
    const p = el.querySelector("p");
    s.k = 2;
    await tick();
    expect(el.querySelector("p")).not.toBe(p);
    expect([text(), el.querySelector("p").className]).toEqual(["1", "c1"]);
    s.n = 2;
    await tick();
    expect([text(), el.querySelector("p").className]).toEqual(["2", "c2"]);
    expect([p.textContent, p.className, log.draws]).toEqual(["1", "c1", 2]);
  });
});
