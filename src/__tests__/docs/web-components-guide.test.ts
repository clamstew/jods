import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { ancestor, define, JodsElement } from "../../element";
import { html, render } from "../../html";

// Runs the code blocks of the guide itself, so the page cannot drift from the library.
const page = readFileSync("docs/docs/guides/web-components.md", "utf8");
const blocks = [...page.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);
const run = (find: string, result = "undefined", nth = 0): any => {
  const code = blocks.filter((block) => block.includes(find))[nth];
  const body = code.replace(/^import .*$/gm, "").split("// in another component")[0];
  return new Function("store", "JodsElement", "html", "ancestor", `${body}\nreturn ${result};`)(
    store,
    JodsElement,
    html,
    ancestor
  );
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

it("without a class: the same counter, with a store for all of them", async () => {
  const code = blocks.find((block) => block.includes('define("my-counter", () =>'))!.replace(/^import .*$/gm, "").replace("my-counter", "my-counter-2");
  new Function("store", "define", "html", code)(store, define, html);
  const [a, b] = [add("my-counter-2"), add("my-counter-2")];
  a.querySelector("button").click();
  await paint();
  expect([a, b].map((el) => el.querySelector("b").textContent)).toEqual(["1", "1"]);
});

it("without a class: props have first values, and the element is given to the function", async () => {
  const code = blocks.find((block) => block.includes('define("user-card", {'))!.replace("user-card", "user-card-2");
  new Function("define", "html", code)(define, html);
  const card: any = document.createElement("user-card-2");
  const user = store({ name: "Pip", photo: "/pip.png" });
  card.user = user;
  document.body.append(card);
  expect(card.querySelector("img").getAttribute("width")).toBe("40");
  card.setAttribute("size", "64");
  user.name = "Dewey";
  await paint();
  expect([card.querySelector("img").getAttribute("width"), card.textContent.trim()]).toEqual(["64", "Dewey"]);
});

it("a store in a field belongs to one element", async () => {
  run("state = store({ count", "OwnCounter");
  const [a, b] = [add("own-counter"), add("own-counter")];
  a.querySelector("button").click();
  await paint();
  expect([a, b].map((el) => el.textContent)).toEqual(["1", "0"]);
});

it("ancestor finds the parent store across Shadow DOM", async () => {
  const parent = blocks.find((block) => block.startsWith("// x-tabs.ts"))!;
  const child = blocks.find((block) => block.includes("ancestor(this, XTabs)"))!;
  const body = [parent, child]
    .join("\n")
    .replace(/^import .*$/gm, "")
    .replace(/^export class /gm, "class ");
  const { XTabs, XTab } = new Function(
    "store",
    "JodsElement",
    "html",
    "ancestor",
    `${body}\nreturn { XTabs, XTab };`
  )(store, JodsElement, html, ancestor);
  flush();
  expect(customElements.get("x-tabs")).toBe(XTabs);
  expect(customElements.get("x-tab")).toBe(XTab);
  const tabs = document.createElement("x-tabs");
  const a = document.createElement("x-tab") as HTMLElement & { name: string };
  a.name = "a";
  const b = document.createElement("x-tab") as HTMLElement & { name: string };
  b.name = "b";
  a.textContent = "A";
  b.textContent = "B";
  tabs.append(a, b);
  document.body.append(tabs);
  const button = (el: Element) => el.shadowRoot!.querySelector("button")!;
  flush();
  expect(tabs.shadowRoot!.querySelector("slot")).toBeTruthy();
  expect(button(a).hasAttribute("data-active")).toBe(true);
  button(b).click();
  await paint();
  expect(button(a).hasAttribute("data-active")).toBe(false);
  expect(button(b).hasAttribute("data-active")).toBe(true);
});

it("props reach the component", () => {
  run("UserCard.define");
  const team = { lead: { name: "Pip", photo: "pip.png" } };
  render(document.body, html`<user-card .user=${team.lead} size="64"></user-card>`);
  const card = document.querySelector("user-card")!;
  flush();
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
  flush();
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
  flush();
  expect(theme.color).toBe("red");
  render(box, html`<div .innerHTML=${"<b>hi</b>"}></div>`);
  flush();
  expect(box.querySelector("b")!.textContent).toBe("hi");
});

it("a part shows only if it is there, and can be a function", () => {
  const box = document.createElement("div");
  document.body.append(box);
  const [, part] = /``\s(\$\{user\.note.*?\})\s``/.exec(page)!;
  const show = new Function("user", "html", `return html\`${part}\`;`);
  for (const note of ["", "Hi"]) {
    render(box, show({ note }, html));
    flush();
    expect(box.textContent).toBe(note);
  }
  render(box, show({ note: 0 }, html));
  flush();
  expect(box.textContent).toBe("0"); // the trap that the page names

  const code = blocks.find((block) => block.includes("priceTag"))!;
  render(box, new Function("cart", "html", code.replace(/^html`/m, "return html`"))({ total: 5 }, html));
  flush();
  expect(box.textContent).toBe("Total: 5 €");
});

it("a shortcut sees that someone types in a field of a shadow root", () => {
  const [, line] = /`(if \(event\.composedPath.*?return;)`/.exec(page)!;
  const press = new Function("event", `${line}\nreturn "runs";`);
  const host = document.createElement("div");
  host.attachShadow({ mode: "open" }).innerHTML = "<input /><button></button>";
  document.body.append(host);
  const results = Array.from(host.shadowRoot!.children).map((on) => {
    let result: unknown;
    window.addEventListener("keydown", (event) => (result = press(event)), { once: true });
    on.dispatchEvent(new Event("keydown", { bubbles: true, composed: true }));
    return result;
  });
  flush();
  expect(results).toEqual([undefined, "runs"]);
});
