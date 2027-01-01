import { afterEach, expect, it, vi } from "vitest";
import { JodsElement } from "../../element";
import { html, render } from "../../html";
import { store } from "../../index";

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });
const wait = () => new Promise((done) => setTimeout(done));

it("a date of Temporal can be an attribute and the value of a field", () => {
  // It has a text, but `"" + date` is an error
  const date = { toString: () => "2027-01-01", valueOf() { throw new TypeError("use compare()"); } };
  const box = document.createElement("div");
  const draw = (x: unknown) => render(box, html`<time datetime=${x} title="on ${x}">${x}</time><input value=${x} /><input .value=${x} /><textarea value=${x}></textarea>`);
  draw(date);
  expect(box.querySelector("time")!.outerHTML).toBe('<time datetime="2027-01-01" title="on 2027-01-01">2027-01-01</time>');
  expect(Array.from(box.querySelectorAll<HTMLInputElement>("input, textarea"), (x) => x.value)).toEqual(["2027-01-01", "2027-01-01", "2027-01-01"]);
});

it("after a value that has no text, the next good one is shown at once", () => {
  const box = document.createElement("div");
  const draw = (x: unknown) => render(box, html`<input value=${x} /><p class="a ${x}"></p><b>${x}</b>`);
  const see = () => [box.querySelector("input")!.value, box.querySelector("p")!.className, box.querySelector("b")!.textContent];
  draw("one");
  for (const bad of [Symbol("x"), Object.create(null)]) {
    expect(() => draw(bad)).toThrow();
    draw("two");
    expect(see()).toEqual(["two", "a two", "two"]);
    draw("one");
    expect(see()).toEqual(["one", "a one", "one"]);
  }
});

it("a page that the browser has translated goes on", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const s = store({ user: null as string | null, rows: [1, 2], n: 0 });
  class Translated extends JodsElement {
    render() {
      const wait = s.user ? html`<b>${s.user}</b>` : "Loading";
      return html`<p>${wait}</p><ul>${s.rows.map((x) => html`<li key=${x}>${s.user ? html`<u>${x}</u>` : "wait"}</li>`)}</ul><i>${s.n}</i>`;
    }
  }
  Translated.define("x-translated");
  document.body.innerHTML = "<x-translated></x-translated>";
  await wait();
  // Chrome puts a <font> with another text in the place of each text
  const texts: Text[] = [], all = document.createTreeWalker(document.body, 4);
  while (all.nextNode()) if ((all.currentNode as Text).data) texts.push(all.currentNode as Text);
  for (const t of texts) t.replaceWith(Object.assign(document.createElement("font"), { textContent: t.data.toUpperCase() }));
  s.user = "Ann";
  s.n++;
  await wait();
  expect(error).not.toHaveBeenCalled();
  expect(document.body.textContent).toBe("Ann121");
  s.user = "Bob";
  s.rows.reverse();
  s.n++;
  await wait();
  expect(document.body.textContent).toBe("Bob212");
});

it("a property of an element with is= goes through its setter", () => {
  const got: unknown[] = [];
  customElements.define("x-is-button", class extends HTMLButtonElement {
    set label(x: unknown) { got.push(x); }
  }, { extends: "button" });
  const box = document.createElement("div");
  for (const x of [1, 2]) render(box, html`<button is="x-is-button" .label=${x}></button>`);
  expect(got).toEqual([1, 2]);
});

it("a form can have fields with the names attributes and matches", () => {
  const box = document.createElement("div"), sent: unknown[] = [];
  document.body.append(box);
  render(box, html`<form class=${"a"} @submit=${(e: any) => sent.push(new FormData(e.target).get("matches"))}>
    <input name="attributes" value="red" /><input name="matches" .value=${"3"} /><button>Save</button>
  </form>`);
  // In a browser, `form.matches` is the field now. jsdom does not do that
  Object.defineProperty(box.querySelector("form"), "matches", { value: box.querySelectorAll("input")[1] });
  const event = new Event("submit", { cancelable: true });
  Object.assign(event, { submitter: box.querySelector("button") });
  box.querySelector("form")!.dispatchEvent(event);
  expect([sent, event.defaultPrevented]).toEqual([["3"], true]);
});
