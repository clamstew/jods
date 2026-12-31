import { expect, it } from "vitest";
import { store } from "../../index";
import { html, render } from "../../html";

const sends = (root: Element, name: string) => new FormData(root.querySelector("form")!).get(name);

it("a <select> shows and sends the value of the store when its options change in the same drawing", () => {
  const cities: Record<string, string[]> = { ch: ["Bern", "Basel"], it: ["Milan", "Rome"], none: [] };
  const s = store({ country: "ch", city: "Bern" }), root = document.body.appendChild(document.createElement("div"));
  const draw = () => render(root, html`<form><select name="city" value=${s.city}>${cities[s.country].map((x) => html`<option key=${x}>${x}</option>`)}</select></form>`);
  draw();
  expect(sends(root, "city")).toBe("Bern");
  s.country = "it";
  s.city = "Rome";
  draw();
  expect(sends(root, "city")).toBe("Rome"); // was "Milan": the browser takes the first one when the chosen one goes away
  s.country = "none";
  draw();
  expect(sends(root, "city")).toBe(null);
  s.country = "it";
  draw();
  expect(sends(root, "city")).toBe("Rome");
  root.remove();
});

it("what somebody has chosen stays when something else is drawn", () => {
  const s = store({ size: "XXL", n: 0, sizes: ["s", "m"] }), root = document.createElement("div");
  const draw = () => render(root, html`<select value=${s.size}>${s.sizes.map((x) => html`<option>${x}</option>`)}</select>${s.n}`);
  draw();
  const select = root.querySelector("select")!;
  select.value = "m";
  s.n++;
  draw();
  s.sizes.push("l");
  draw();
  expect(select.value).toBe("m");
  s.size = "l";
  draw();
  expect(select.value).toBe("m"); // it was chosen by a person: the store does not take it away
  select.value = "l";
  draw();
  s.size = "s";
  draw();
  expect(select.value).toBe("s"); // it shows what the store has again, so it follows
});

it("what somebody has chosen again stays too", () => {
  const s = store({ size: "s", n: 0 }), root = document.createElement("div");
  const draw = () => render(root, html`<select value=${s.size}><option>s</option><option>m</option></select><input value=${s.size} />${s.n}`);
  draw();
  const [select, input] = Array.from(root.querySelectorAll<HTMLInputElement>("select, input"));
  for (const text of ["m", "s"]) {
    select.value = input.value = text;
    if (text === "m") s.size = text; // saved
    s.n++;
    draw();
    expect([select.value, input.value]).toEqual([text, text]); // "s" was there before "m", but now a person wants it
  }
  s.size = "l";
  draw();
  expect(input.value).toBe("s");
});

it("a choice moves with its option", () => {
  const s = store({ last: "Bern", cities: ["Bern", "Basel", "Zug"] }), root = document.createElement("div");
  const draw = () => render(root, html`<select value=${s.last}>${s.cities.map((x) => html`<option>${x}</option>`)}</select>`);
  draw();
  const select = root.querySelector("select")!;
  select.value = "Zug";
  s.last = "Zug";
  s.cities = ["Zug", "Bern", "Basel"];
  draw();
  expect(select.value).toBe("Zug"); // was "Basel", the one that is at its place now
});

it("a <select> shows what the store has, or what a person has chosen since then: random programs", () => {
  for (let seed = 1; seed <= 400; seed++) {
    let n = seed * 7919;
    const pick = (most: number) => (n = (n * 48271) % 2147483647) % most, names = ["a", "b", "c", "d"];
    const some = () => names.filter(() => pick(3)).sort(() => pick(3) - 1);
    const s = store({ is: "a", n: 0, names: some() }), root = document.createElement("div"), key = pick(2);
    const draw = () => render(root, html`<select value=${s.is}>${s.names.map((x) => (key ? html`<option key=${x}>${x}</option>` : html`<option>${x}</option>`))}</select>${s.n}`);
    const has = (x: string) => (s.names.includes(x) ? x : "");
    let was = s.is, own: string | null = null, shown = has(was);
    const log: string[] = [];
    draw();
    const select = root.querySelector("select")!;
    for (let step = 0; step < 12; step++) {
      const options = Array.from(select.options, (x) => x.value), to = options[pick(options.length || 1)];
      if (pick(2) && to && to !== select.value) {
        select.value = own = to;
        if (to === shown) own = null; // back to what we show: nobody can tell
        log.push("chooses " + to);
      }
      const what = pick(5);
      if (what === 0) s.is = names[pick(4)];
      if (what === 1) s.names = some();
      if (what === 2 || what === 3) s.is = select.value || s.is;
      if (what === 2) s.names = some();
      s.n++;
      log.push(`${s.is} of ${s.names}`);
      draw();
      if (own === was || (own && !has(own))) own = null; // it is saved, or not there any more
      shown = own ? "?" : has(s.is);
      expect(select.value, `program ${seed}: ${log.join(" | ")}`).toBe(own ?? shown);
      was = s.is;
    }
  }
});

it("where several can be chosen, all that a person has chosen stay", () => {
  for (const first of ["a", "b", null]) {
    const s = store({ first, names: ["a", "b", "c", "d"] }), root = document.createElement("div");
    const draw = () => render(root, html`<select multiple value=${s.first}>${s.names.map((x) => html`<option key=${x}>${x}</option>`)}</select>`);
    draw();
    const select = root.querySelector("select")!, chosen = () => Array.from(select.selectedOptions, (x) => x.value).sort().join("");
    for (const x of Array.from(select.options)) x.selected = x.value !== "d";
    s.names.reverse();
    draw();
    expect(chosen()).toBe("abc");
    if (first !== "b") continue;
    s.first = "d"; // a person has chosen, so the store does not change it
    s.names.reverse();
    draw();
    expect(chosen()).toBe("abc");
  }
});

it("a list that is used directly shows what was added to it", () => {
  const s = store({ tags: ["a"] }), root = document.createElement("div"), draw = () => render(root, html`<p>${s.tags}</p>`);
  draw();
  const text = root.querySelector("p")!.firstChild;
  s.tags.push("b");
  draw();
  expect([root.textContent, root.querySelector("p")!.firstChild === text]).toEqual(["ab", true]);
  const list = ["x"], plain = () => render(root, html`<p>${list}</p>`);
  plain();
  list.push("y");
  plain();
  expect(root.textContent).toBe("xy");
});
