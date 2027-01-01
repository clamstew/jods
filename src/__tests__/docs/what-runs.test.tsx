import React from "react";
import { act, render as mount } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { batch, beginBatch, commitBatch } from "../../batch";
import { computed, flush, json, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { useJods } from "../../frameworks/react";

// What docs/docs/api-reference.md, fine-grained-reactivity.md and guides/web-components-reference.md say about who runs when.
const app = () =>
  store({ count: 0, theme: "light", user: { name: "Pip", age: 4 } as Record<string, unknown>, items: [{ done: false }, { done: false }], double: computed((): number => 0) });
type App = ReturnType<typeof app>;
const KEY = Symbol("my note");

afterEach(() => {
  document.body.textContent = "";
  vi.restoreAllMocks();
});

it.each<[string, (s: App) => unknown, (s: App) => unknown, number]>([
  ["one key, and that key", (s) => s.count, (s) => s.count++, 1],
  ["one key, and another one", (s) => s.count, (s) => (s.theme = "dark"), 0],
  ["several writes", (s) => [s.count, s.theme], (s) => ((s.count = 1), (s.theme = "dark"), (s.count = 2)), 1],
  ["nothing, and anything", () => 0, (s) => (s.user.age = 5), 1],
  ["everything", (s) => json(s), (s) => (s.user.age = 5), 1],
  ["a nested key, and its neighbour", (s) => s.user.name, (s) => (s.user.age = 5), 0],
  ["an object without a key in it", (s) => s.user, (s) => (s.user.name = "Ash"), 0],
  ["the list of keys, and a new key", (s) => Object.keys(s.user), (s) => (s.user.role = "scout"), 1],
  ["a key that is not there yet", (s) => s.user.role, (s) => (s.user.role = "scout"), 1],
  ["`in`, and a deleted key", (s) => "age" in s.user, (s) => delete s.user.age, 1],
  ["one item, and another item in the list", (s) => s.items[0].done, (s) => (s.items[1] = { done: true }), 1],
  ["one item, and push()", (s) => s.items[0].done, (s) => s.items.push({ done: true }), 1],
  ["one item, and a change inside of another one", (s) => s.items[0].done, (s) => (s.items[1].done = true), 0],
  ["the list without anything in it, and push()", (s) => s.items, (s) => s.items.push({ done: true }), 0],
  ["the length of the list, and push()", (s) => s.items.length, (s) => s.items.push({ done: true }), 1],
  ["a Symbol key", (s) => (s as any)[KEY], (s) => ((s as any)[KEY] = 1), 0],
  ["everything, and a Symbol key", (s) => [json(s), JSON.stringify(s), String(s)], (s) => ((s as any)[KEY] = 1), 0],
  ["what it changes itself", (s) => s.count++, (s) => (s.count = 10), 2], // once for the write, once more for its own
])("reads %s: runs again as often as the docs say", (_, read, write, times) => {
  const s = app();
  let runs = 0;
  onUpdate(s, () => {
    runs++;
    read(s);
  });
  for (let i = 0; i < 5; i++) flush();
  runs = 0;
  write(s);
  expect(runs, "not before the code is done").toBe(0);
  for (let i = 0; i < 5; i++) flush();
  expect(runs).toBe(times);
});

it("runs when the code is done, and an error stops nobody", async () => {
  const s = app(), log = vi.spyOn(console, "error").mockImplementation(() => {}), seen: number[] = [];
  onUpdate(s, () => {
    if (s.count) throw new Error("mine");
  });
  onUpdate(s, () => void seen.push(s.count));
  s.count = 1;
  s.count = 2;
  expect(seen).toEqual([0]);
  await 0;
  expect(seen).toEqual([0, 2]);
  expect(String(log.mock.calls)).toContain("mine");
});

it("stops, also at the end of a block", () => {
  const s = app(), stop: any = onUpdate(s, () => s.count);
  expect(stop[Symbol.dispose ?? Symbol.for("Symbol.dispose")]).toBeTypeOf("function");
  let runs = 0;
  const end = onUpdate(s, () => void (s.count, runs++));
  s.count++;
  end();
  flush();
  expect(runs).toBe(1); // it does not hear of the change before it, without flush()
});

it("json() leaves out Symbol keys, and gives the same objects for what did not change", () => {
  const s = app();
  (s as any)[KEY] = 1;
  const before = json(s);
  expect(Object.getOwnPropertySymbols(before)).toEqual([]);
  s.count++;
  expect(json(s).user).toBe(before.user);
});

it("useJods(): json(state) follows everything, one key only that key", () => {
  const s = app(), runs = { all: 0, one: 0 };
  const All = () => (runs.all++, (<p>{json(useJods(s)).count}</p>)), One = () => (runs.one++, (<p>{useJods(s).count}</p>));
  mount(<><All /><One /></>);
  const start = { ...runs };
  act(() => void ((s.user.age = 5), flush()));
  expect([runs.all > start.all, runs.one > start.one]).toEqual([true, false]);
});

let n = 0;
function element(render: (this: InstanceType<typeof JodsElement>) => any) {
  class El extends JodsElement {
    static runs = 0;
    render() {
      El.runs++;
      return render.call(this);
    }
  }
  El.define(`x-what-runs-${n++}`);
  document.body.append(new El());
  flush();
  return El;
}

it("an element follows several stores, and runs once", () => {
  const a = store({ n: 1 }), b = store({ n: 2 }), El = element(() => html`${a.n} / ${b.n}`);
  El.runs = 0;
  a.n = 3;
  b.n = 4;
  flush();
  expect([El.runs, document.body.textContent]).toEqual([1, "3 / 4"]);
});

it("who changes what it reads runs two more times at most", () => {
  const telemetry = store({ renders: 0 }), s = store({ n: 0, own: 0 });
  let runs = 0;
  onUpdate(s, () => void (s.n, s.own++, runs++));
  const El = element(() => html`${s.n}${(telemetry.renders += 1) && ""}`);
  const settle = () => {
    for (let i = 0; i < 5; i++) flush();
    return [runs, El.runs].map((x) => ((runs = El.runs = 0), x));
  };
  expect(settle()).toEqual([1, 3]); // onUpdate runs once on attach; the element still paints, and two more
  s.n++;
  expect(settle()).toEqual([2, 2]); // one for the change, and one more
});

it("an element that has read nothing needs update()", () => {
  const s = store({ n: 1 });
  let ready = false;
  element(() => (ready ? html`${s.n}` : null));
  ready = true;
  s.n = 2;
  flush();
  expect(document.body.textContent).toBe("");
  (document.body.firstElementChild as any).update();
  flush();
  s.n = 3;
  flush();
  expect(document.body.textContent).toBe("3");
});

it("batch() draws the page before it returns, and flush() does too", () => {
  const s = store({ open: false });
  element(() => (s.open ? html`<input>` : null));
  batch(s, () => void (s.open = true));
  expect(document.querySelector("input")).toBeTruthy();
  s.open = false;
  flush();
  expect(document.querySelector("input")).toBeNull();
});

/** The first code block of a page that has this in it, without its imports. */
const block = (page: string, has: string) =>
  Array.from(readFileSync(`docs/docs/${page}.md`, "utf8").matchAll(/```jsx?\n([\s\S]*?)```/g), (m) => m[1]).find((code) => code.includes(has))!.replace(/^import .*\n/gm, "");
const run = (code: string, names: Record<string, unknown>) => {
  const said: unknown[][] = [], all = { batch, computed, flush, html, json, onUpdate, store, JodsElement, console: { log: (...x: unknown[]) => void said.push(x) }, ...names };
  new Function(...Object.keys(all), code)(...Object.values(all));
  return said;
};

it("guides/state-update-flow: the code logs what its comments say", () => {
  const said = run(block("guides/state-update-flow", "user.full"), {});
  expect(said).toEqual([["Pip Hazel"]]);
  flush();
  expect(said).toEqual([["Pip Hazel"], ["Ash Hazel"]]);
});

it("api-reference: flush()", () => {
  expect(run(block("api-reference", "flush(); // 2"), {})).toEqual([[0], [2]]);
});

it("batch: the field is there when it returns, and in two calls everybody has heard", () => {
  const form = store({ editing: false, name: "" });
  element(() => (form.editing ? html`<input value=${form.name}>` : null));
  run(block("batch", "form.editing"), { form });
  expect((document.activeElement as HTMLInputElement).value).toBe("Pip");
  const cart = store({ items: [] as string[] }), seen: number[] = [];
  onUpdate(cart, () => void seen.push(cart.items.length));
  run(block("batch", "beginBatch(cart)"), { cart, apple: "a", pear: "b", beginBatch, commitBatch });
  expect(seen).toEqual([0, 2]);
});
