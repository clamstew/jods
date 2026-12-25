import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { store } from "../../index";
import { JodsElement } from "../../element";
import { html, render } from "../../html";

// Runs the code blocks of the guide itself, so the page cannot drift from the library.
const page = readFileSync("docs/docs/guides/web-components.md", "utf8");
const blocks = [...page.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);
const run = (find: string, result = "undefined", nth = 0): any => {
  const code = blocks.filter((block) => block.includes(find))[nth];
  const body = code.replace(/^import .*$/gm, "").split("// in another component")[0];
  return new Function("store", "JodsElement", "html", `${body}\nreturn ${result};`)(store, JodsElement, html);
};
const add = (tag: string) => {
  const el: any = document.createElement(tag);
  document.body.append(el);
  return el;
};
const paint = () => Promise.resolve();
afterEach(() => void (document.body.textContent = ""));

it("the first component counts, and all copies share the store", async () => {
  run("MyCounter.define");
  const [a, b] = [add("my-counter"), add("my-counter")];
  a.querySelector("button").click();
  await paint();
  expect([a, b].map((el) => el.querySelector("b").textContent)).toEqual(["1", "1"]);
});

it("a store in a field belongs to one element", async () => {
  run("state = store({ count", "MyCounter").define("own-counter");
  const [a, b] = [add("own-counter"), add("own-counter")];
  a.querySelector("button").click();
  await paint();
  expect([a, b].map((el) => el.textContent)).toEqual(["1", "0"]);
});

it("props reach the component", () => {
  run("UserCard.define");
  const team = { lead: { name: "Pip", photo: "pip.png" } };
  render(document.body, html`<user-card .user=${team.lead} size="64"></user-card>`);
  const card = document.querySelector("user-card")!;
  expect(card.textContent!.trim()).toBe("Pip");
  expect(card.querySelector("img")!.getAttribute("width")).toBe("64");
});

it("the todo list adds, checks, and keeps its rows", async () => {
  const todos = run("TodoList.define", "todos");
  const el = add("todo-list");
  const row = el.querySelector("li");
  const input = el.querySelector("form input");
  input.value = "Write docs";
  input.dispatchEvent(new Event("input"));
  el.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
  await paint();
  expect(el.querySelectorAll("li").length).toBe(2);
  expect(input.value).toBe("");
  row.querySelector("input").dispatchEvent(new Event("change"));
  expect(todos.items[0].done).toBe(true);
  todos.items.reverse();
  await paint();
  expect(el.querySelectorAll("li")[1]).toBe(row);
});

it("a form with start values keeps what was typed until it is saved", async () => {
  const code = blocks.find((block) => block.includes("SettingsForm.define"))!;
  const settings = store({ name: "Pip", size: "small", saves: 0 });
  new Function("settings", "JodsElement", "html", code.replace("return html`", "return html`${settings.saves}"))(
    settings, JodsElement, html
  );
  const el = add("settings-form");
  const [name, size] = [el.querySelector("input"), el.querySelector("select")];
  expect([name.value, size.value]).toEqual(["Pip", "small"]);
  name.value = "Ash";
  size.value = "large";
  settings.saves++; // renders again, for another reason
  await paint();
  expect(el.textContent).toContain("1");
  expect([name.value, size.value]).toEqual(["Ash", "large"]);
  el.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
  expect([settings.name, settings.size]).toEqual(["Ash", "large"]);
});

it("the clock stops when it is removed", async () => {
  vi.useFakeTimers({ now: new Date(2026, 0, 1, 12, 0, 0) });
  run("LiveClock", "LiveClock").define("live-clock");
  const el = add("live-clock");
  const first = el.textContent;
  await vi.advanceTimersByTimeAsync(1000);
  expect(el.textContent).not.toBe(first);
  el.remove();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

it("an element can send an event, and .innerHTML shows trusted HTML", async () => {
  run("ColorPick.define");
  const theme = store({ color: "" });
  const box = document.createElement("div");
  document.body.append(box);
  render(box, html`<color-pick @pick=${(e: CustomEvent) => (theme.color = e.detail)}></color-pick>`);
  await paint();
  box.querySelector("button")!.click();
  expect(theme.color).toBe("red");
  render(box, html`<div .innerHTML=${"<b>hi</b>"}></div>`);
  expect(box.querySelector("b")!.textContent).toBe("hi");
});

/** The two halves of a block with "// Before" and "// After", each run as a function of its `html`. */
const halves = (find: string) => {
  const code = blocks.find((block) => block.includes("// After") && block.includes(find))!;
  return code.split("// After").map((half) => half.replace(/^html`/gm, "return html`"));
};

it("the short forms show the same as the long ones", async () => {
  for (const note of ["", "Hi"]) {
    const [before, after] = halves("user.note").map((half) => {
      const box = document.createElement("div");
      render(box, new Function("user", "html", half)({ note }, html));
      return box.textContent;
    });
    expect([before, after]).toEqual([note, note]);
  }
  const box = document.createElement("div");
  document.body.append(box);
  render(box, html`${0 && html`<p></p>`}`);
  expect(box.textContent).toBe("0"); // the trap that the page names

  for (const half of halves("price-tag")) {
    render(box, new Function("item", "JodsElement", "html", half)({ price: 5 }, JodsElement, html));
    expect(box.textContent).toBe("5 €");
  }

  for (const half of halves("user.first")) {
    const user = store({ first: "Pip", last: "Hazel" });
    render(box, new Function("user", "html", half)(user, html));
    const [first, last] = Array.from(box.querySelectorAll("input"));
    expect([first.value, last.value]).toEqual(["Pip", "Hazel"]);
    last.value = "Oak";
    last.dispatchEvent(new Event("input", { bubbles: true }));
    expect({ ...user }).toMatchObject({ first: "Pip", last: "Oak" });
  }
});

it("a shortcut sees that someone types in a field of a shadow root", () => {
  const [before, after] = halves("composedPath").map((half) => new Function("event", `${half}\nreturn "runs";`));
  const host = document.createElement("div");
  host.attachShadow({ mode: "open" }).innerHTML = "<input /><button></button>";
  document.body.append(host);
  const press = (key: (event: Event) => unknown, on: Element) => {
    let result: unknown;
    window.addEventListener("keydown", (event) => (result = key(event)), { once: true });
    on.dispatchEvent(new Event("keydown", { bubbles: true, composed: true }));
    return result;
  };
  const [input, button] = Array.from(host.shadowRoot!.children);
  expect([press(before as any, input), press(after as any, input)]).toEqual(["runs", undefined]);
  expect(press(after as any, button)).toBe("runs");
});
