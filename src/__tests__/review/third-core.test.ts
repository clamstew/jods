import { expect, it } from "vitest";
import { computed, flush, json, store } from "../../index";
import { history } from "../../history";
import { html, render } from "../../html";
import { html as sent, render as take } from "../../html/hydrate";

const deep = <T>(o: T): T => (Object.values(o as any).forEach((v) => v && typeof v === "object" && deep(v)), Object.freeze(o));

it("1 frozen data: from a part of it back to all of it", () => {
  const tree = deep({ name: "root", children: [{ name: "a", children: [] }] }), s: any = store({ tree: null, open: null });
  s.tree = tree;
  s.open = s.tree.children[0];
  s.open = tree;
  expect(s.open.name).toBe("root"); // "a": the write did nothing
  // a copy of json() too, nobody froze anything
  const t: any = store({ tree: { name: "root", children: [{ name: "a", children: [] }] }, draft: null, open: null }), copy = json(t.tree);
  t.draft = copy;
  t.open = t.draft.children[0];
  t.open = copy;
  expect(t.open.name).toBe("root");
});

it("2 undo: a row takes the place of its changed copy", () => {
  const s: any = store({ draft: null, rows: [{ id: 1, text: "old" }] }), past = history(s);
  s.draft = { ...s.rows[0], text: "new" };
  flush();
  past.clear();
  Object.assign(s.rows[0], s.draft); // Save
  s.draft = s.rows[0];
  flush();
  expect(past.canUndo).toBe(true);
  past.undo();
  expect(s.rows[0].text).toBe("old");
});

it("4 after an error in a drawing, what somebody typed stays", () => {
  const root = document.createElement("div"), good = {}, s = { bad: false };
  class Chart extends HTMLElement { set data(_: any) { if (s.bad) throw new Error("no data"); } }
  customElements.define("x-chart-4", Chart);
  const data = [good, {}], draw = (d: any) => render(root, html`<input value=${"a"} /><x-chart-4 .data=${d}></x-chart-4>`);
  draw(data[0]);
  const input = root.querySelector("input")!;
  input.value = "typed";
  s.bad = true;
  expect(() => draw(data[1])).toThrow();
  s.bad = false;
  draw(data[1]);
  expect(root.querySelector("input")!.value).toBe("typed");
});

it("5 HTML of a server: a <select size=3>, or with a disabled group, shows what the store has", () => {
  for (const [attr, before] of [["size=3", ""], ["", "<optgroup disabled label=x><option>z</option></optgroup>"]]) {
    const root = document.createElement("div");
    const strings: any = [`<select ${attr} value=`, `>${before}<option>a</option><option>b</option></select>`];
    strings.raw = strings;
    root.innerHTML = `<select ${attr} value="b">${before}<option>a</option><option>b</option></select>`;
    const el = root.querySelector("select")!, was = el.value;
    take(root, sent(strings, "b"));
    expect([root.querySelector("select") === el, was, el.value]).toEqual([true, attr ? "" : "a", "b"]);
  }
});

it("7 a sealed object: undo works, and goes on working", () => {
  const s: any = store({ user: null, n: 0 });
  s.user = Object.seal({ name: "Ann" });
  const past = history(s);
  flush();
  past.clear();
  s.user.name = "Eva";
  past.undo(); // threw: Cannot delete property 'name'
  expect(s.user.name).toBe("Ann");
  s.n = 1;
  expect(past.canUndo).toBe(true); // no step was written down after the error
});

it("10 json() of a store with a computed list: a change in a draft made of it does not change the computed value", () => {
  const form: any = store({ text: "a,b", tags: computed(() => form.text.split(",")) }), draft: any = store(json(form));
  draft.tags.push("x");
  expect([form.tags, json(form).tags, draft.tags.length]).toEqual([["a", "b"], ["a", "b"], 3]);
});
