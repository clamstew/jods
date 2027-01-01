// A browser that translates the page puts a <font> with another text in the place of each text node
import { expect, it } from "vitest";
import { html, render } from "../../html";

const translate = (root: Node): void => {
  const texts: Text[] = [], all = document.createTreeWalker(root, 4);
  while (all.nextNode()) if ((all.currentNode as Text).data.trim() && !all.currentNode.parentElement!.closest("font")) texts.push(all.currentNode as Text);
  for (const t of texts) t.replaceWith(Object.assign(document.createElement("font"), { textContent: t.data.toUpperCase() }));
};

it.each<[string, (n: string) => any, string]>([
  ["alone in its element", (n) => html`<p>${n}</p>`, "b"],
  ["behind another text", (n) => html`<p>Hello ${n}</p>`, "HELLO b"],
  ["in front of one", (n) => html`<p>${n}, hello</p>`, "b, HELLO"],
  ["behind an element", (n) => html`<p>Hi <b>x</b> ${n}</p>`, "HI X b"],
  ["behind a list and a template", (n) => html`<div>${[1, 2].map((x) => html`<i>${x}</i>`)}${html`<u>u</u>`} ${n}</div>`, "12U b"],
  ["in the rows of a list", (n) => html`<ul>${[1, 2].map((x) => html`<li key=${x}>${x} ${n}</li>`)}</ul>`, "1 b2 b"],
  ["a template in its place", (n) => html`<p>${n === "b" ? html`<b>b</b>` : n}</p>`, "b"],
  ["it in the place of a template", (n) => html`<p>${n === "a" ? html`<b>a</b>` : n}</p>`, "b"],
])("a text %s is written after that", (_, view, want) => {
  const root = document.createElement("div");
  render(root, view("a"));
  translate(root);
  render(root, view("b"));
  expect(root.textContent).toBe(want);
  translate(root);
  render(root, view("a"));
  render(root, view("b"));
  expect(root.textContent!.toLowerCase()).toBe(want.toLowerCase());
});

it("any change after any translation shows what a new page shows, and the field stays the same one", () => {
  let n = 1, ids = 0;
  const pick = (most: number): number => (n = (n * 48271) % 2147483647) % most, word = (): string => "abcd"[pick(4)];
  const add = (): any => ({ id: ++ids, t: word(), n: pick(3), m: word(), on: !pick(2) });
  const row = (r: any): any => html`<li key=${r.id}>${r.t} <b>${r.n}</b> of ${r.m}${r.on ? html`<i>${r.t}!</i>` : ""}</li>`;
  const view = (s: any): any => html`<section><h1>List of ${s.name}</h1>${s.open ? html`<p>open ${s.a}</p>` : "closed"}<input><ul>${s.rows.map(row)}</ul><p title=${s.a}>${s.a} and ${s.b}</p>${s.late && html`<em>${s.b}</em>`}${s.b}</section>`;
  for (let seed = 1; seed < 60; seed++) {
    n = seed * 7919;
    const s: any = { name: word(), open: !pick(2), a: word(), b: pick(9), rows: [add(), add()], late: !pick(2) }, root = document.createElement("div"), log: string[] = [];
    const acts: Record<string, () => unknown> = {
      name: () => (s.name = word()), open: () => (s.open = !s.open), a: () => (s.a = word()), b: () => (s.b = pick(9)), late: () => (s.late = !s.late),
      push: () => s.rows.push(add()), out: () => s.rows.splice(pick(3), 1), turn: () => s.rows.reverse(), row: () => s.rows[0] && Object.assign(s.rows[0], add(), { id: s.rows[0].id }),
    };
    render(root, view(s));
    const input = root.querySelector("input");
    for (let k = 0; k < 25; k++) {
      if (!pick(3)) {
        log.push("translate");
        translate(root);
      }
      for (let i = 1 + pick(3); i--; ) {
        const name = Object.keys(acts)[pick(9)];
        log.push(name);
        acts[name]();
      }
      render(root, view(s));
      const fresh = document.createElement("div");
      render(fresh, view(s));
      expect([root.textContent!.toLowerCase(), root.querySelector("input") === input], `${seed}: ${log.join()}`).toEqual([fresh.textContent!.toLowerCase(), true]);
    }
  }
});
