import { expect, it } from "vitest";
import { store } from "../../index";
import { history } from "../../history";
import { html, render } from "../../html";
import { render as take, html as sent } from "../../html/hydrate";

it("15 a list in the middle of the text of a property", () => {
  const s = store({ tags: ["a"] }), root = document.createElement("div"), draw = () => render(root, html`<p .title="tags: ${s.tags}" .innerHTML="<b>${s.tags}</b>"></p>`);
  draw();
  s.tags.push("b");
  draw();
  const p = root.querySelector("p")!;
  expect([p.title, p.innerHTML]).toEqual(["tags: a,b", "<b>a,b</b>"]);
});
it("16 .innerHTML in a template: the same text stays, a new one comes, a changed place is put right", () => {
  const s = store({ text: "<br/>a & b", n: 0 }), root = document.createElement("div"), draw = () => render(root, html`<p .innerHTML=${s.text}></p>${s.n}`);
  draw();
  const p = root.querySelector("p")!, br = p.firstChild;
  s.n++; draw();
  expect(p.firstChild === br).toBe(true);
  p.innerHTML = "x"; s.n++; draw();
  expect(p.innerHTML).toBe("<br>a &amp; b");
  s.text = "<i>b"; draw(); s.text = "<br/>a & b"; draw();
  expect(p.innerHTML).toBe("<br>a &amp; b");
});
it("17 a table of a server: rows come, move and go, with and without <thead>", () => {
  for (const head of ["", "<thead><tr><th>x</th></tr></thead>"]) {
    const root = document.createElement("div"), draw = (rows: string[]) => { const all = rows.map((x) => sent`<tr key=${x}><td>${x}</td></tr>`); take(root, head ? sent`<table><thead><tr><th>x</th></tr></thead>${all}</table>` : sent`<table>${all}</table>`); };
    root.innerHTML = `<table>${head}<tr><td>a</td></tr><tr><td>b</td></tr></table>`;
    const a = root.querySelectorAll("td")[0];
    draw(["a", "b"]);
    expect(root.querySelectorAll("td")[0] === a).toBe(true);
    draw(["c", "b", "a"]);
    expect([root.querySelectorAll("td")[2] === a, Array.from(root.querySelectorAll("td"), (x) => x.textContent).join("")]).toEqual([true, "cba"]);
    draw([]); draw(["z"]);
    expect(Array.from(root.querySelectorAll("tr"), (x) => x.textContent).join("")).toBe(head ? "xz" : "z");
  }
});
it("18 rows that change their places and their content, so that the list is as before: no step of undo", async () => {
  const s = store({ b: [{ n: 1 }, { n: 2 }] }), h = history(s), turn = () => new Promise((r) => setTimeout(r));
  s.b[1].n = 1; s.b.reverse(); s.b[1].n = 2;
  await turn();
  expect([JSON.stringify(s), h.canUndo, h.length]).toEqual(['{"b":[{"n":1},{"n":2}]}', false, 0]);
});
it("19 a property gets undefined, null, a number, an object, and back", () => {
  const values = [undefined, null, 5, "a", undefined, "<b>x</b>", undefined, "<b>x</b>", null, {}, undefined, true, "", undefined];
  for (const first of values)
    for (const then of values) {
      const root = document.createElement("div"), draw = (x: any) => render(root, html`<p .mine=${x} .title=${x} .innerHTML=${x}></p>`);
      draw(first);
      const p: any = root.querySelector("p"), plain: any = document.createElement("p");
      draw(then);
      for (const x of [first, then]) { plain.mine = x; plain.title = x; plain.innerHTML = x; }
      expect([p.mine, p.title, p.innerHTML]).toEqual([plain.mine, plain.title, plain.innerHTML]);
    }
});
