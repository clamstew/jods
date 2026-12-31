// What the reviewers of 7.0 found in `jods/html` (#707). Each of these failed before
import { describe, expect, it, vi } from "vitest";
import { define } from "../../element";
import { html as plain, render } from "../../html";
import { html, render as takeOver } from "../../html/hydrate";
import { computed, flush, store } from "../../index";

const sent = (name: string, inside: string): HTMLElement => {
  const el = document.createElement(name);
  el.innerHTML = inside;
  document.body.append(el);
  return el;
};

describe("HTML from a server", () => {
  it("what somebody typed or chose before our script was there stays, and what nobody touched follows the store", () => {
    const s = store({ name: "Ann", mail: "a@b.c", on: false, note: "x" });
    const el = sent("rv-form", '<input id="a" value="Ann"><input id="b" value="a@b.c"><input id="c" type="checkbox"><textarea>x</textarea>');
    const [a, b, c] = Array.from(el.querySelectorAll("input")), t = el.querySelector("textarea")!;
    a.value = "Ann Lee";
    c.checked = true;
    t.value = "x and more";
    define("rv-form", () => html`<input id="a" value=${s.name}><input id="b" value=${s.mail}><input id="c" type="checkbox" ?checked=${s.on}><textarea value=${s.note}></textarea>`);
    expect([el.querySelector("input") === a, a.value, b.value, c.checked, t.value]).toEqual([true, "Ann Lee", "a@b.c", true, "x and more"]);
    s.mail = "new";
    s.name = "Eva";
    flush();
    expect([a.value, b.value]).toEqual(["Ann Lee", "new"]);
  });

  it("render() keeps the elements that are there, and goes on with them", () => {
    const root = sent("main", "<button>3 likes</button><input>"), button = root.querySelector("button"), input = root.querySelector("input")!, s = store({ n: 3 });
    input.value = "typed";
    input.focus();
    const draw = () => takeOver(root, html`<button @click=${() => s.n++}>${s.n} likes</button><input>`);
    draw();
    button!.click();
    draw();
    expect([root.querySelector("button") === button, root.querySelector("input") === input, input.value, document.activeElement === input, button!.textContent]).toEqual([true, true, "typed", true, "4 likes"]);
    root.replaceChildren();
    const other = sent("main", "<p>something else</p>");
    takeOver(other, html`<b>${1}</b>`);
    expect(other.innerHTML.replace(/<!--.*?-->/g, "")).toBe("<b>1</b>");
  });

  it("an attribute that is there already is not written again: a video would load again", () => {
    const el = sent("rv-video", '<video src="/a.mp4" title="old"></video>'), video = el.querySelector("video")!, seen: string[] = [];
    const set = vi.spyOn(video, "setAttribute").mockImplementation((n) => void seen.push(n));
    define("rv-video", () => html`<video src=${"/a.mp4"} title=${"new"}></video>`);
    set.mockRestore();
    expect([el.querySelector("video") === video, seen]).toEqual([true, ["title"]]);
  });
});

it("value= follows the store, also when the browser writes the value in its own way", () => {
  const s = store({ v: "#FF0000" }), root = document.createElement("div"), draw = () => render(root, plain`<input type="color" value=${s.v}>`);
  draw();
  const input = root.querySelector("input")!;
  // jsdom does the same as a browser here
  expect(input.value).toBe("#ff0000");
  s.v = "#00FF00";
  draw();
  expect(input.value).toBe("#00ff00");
  input.value = "#0000ff"; // somebody chose this
  s.v = "#111111";
  draw();
  expect(input.value).toBe("#0000ff");
});

it("a list to choose from shows the value of the store, also when its options come later", () => {
  const s = store({ size: "l", sizes: [] as string[], n: 0 }), root = document.createElement("div");
  const draw = () => render(root, plain`<select value=${s.size}>${s.sizes.map((x) => plain`<option key=${x}>${x}</option>`)}</select><i>${s.n}</i>`);
  draw();
  const select = root.querySelector("select")!;
  s.sizes = ["s", "m", "l"];
  draw();
  expect(select.value).toBe("l");
  select.value = "m"; // somebody chose this
  s.n++;
  draw();
  expect(select.value).toBe("m");
  s.size = "m";
  draw();
  s.size = "s";
  draw();
  expect(select.value).toBe("s");
});

it(".value= of something that is not there is an empty field", () => {
  const root = document.createElement("div"), draw = (v: any) => render(root, plain`<input .value=${v}><textarea .value=${v}></textarea>`);
  const shown = () => [root.querySelector("input")!.value, root.querySelector("textarea")!.value];
  draw(undefined);
  expect(shown()).toEqual(["", ""]);
  draw(0);
  expect(shown()).toEqual(["0", "0"]);
  draw(null);
  expect(shown()).toEqual(["", ""]);
});

it("after an error in a nested template every place shows the new values", () => {
  const s = store({ a: 1, bad: false }), root = document.createElement("div");
  const inner = () => (s.bad ? [{ toString() { throw Error("bad"); } }] : "ok");
  const draw = () => render(root, plain`<p>${inner()}</p><i title=${s.a}>${s.a}</i>`);
  draw();
  s.a = 2;
  s.bad = true;
  try { draw(); } catch { /* that is the point */ }
  s.bad = false;
  draw();
  expect(root.innerHTML.replace(/<!--.*?-->/g, "")).toBe('<p>ok</p><i title="2">2</i>');
});

describe("the store", () => {
  it("finds a row by the object itself too", () => {
    const row = { id: 1 }, s = store({ rows: [{ id: 0 }, row] });
    expect([s.rows.indexOf(row), s.rows.includes(row), s.rows.lastIndexOf(s.rows[0]), s.rows.indexOf({ id: 1 })]).toEqual([1, true, 0, -1]);
  });
  it("a function in the store is followed", () => {
    const s = store({ by: (a: number, b: number) => a - b, rows: [2, 1] }), sorted = computed(() => [...s.rows].sort(s.by));
    expect(sorted()).toEqual([1, 2]);
    s.by = (a, b) => b - a;
    expect(sorted()).toEqual([2, 1]);
  });
  it("a computed value can be the function of map()", () => {
    const s = store({ n: 2 }), twice = computed(() => s.n * 2);
    expect([1, 2].map(twice as any)).toEqual([4, 4]);
  });
});
