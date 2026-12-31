import { expect, it } from "vitest";
import { store } from "../../index";
import { html, render } from "../../html";

it("13 a list that is used directly in an attribute with text around it", () => {
  const s = store({ tags: ["a"] }), root = document.createElement("div"), draw = () => render(root, html`<p class=${s.tags} title="tags: ${s.tags}">x</p>`);
  draw();
  s.tags.push("b");
  draw();
  const p = root.querySelector("p")!;
  expect([p.className, p.title]).toEqual(["a,b", "tags: a,b"]);
});

it("14 fields that save each change show what the store has: random programs", () => {
  for (let seed = 1; seed <= 1500; seed++) {
    let n = seed * 7919;
    const pick = (most: number) => (n = (n * 48271) % 2147483647) % most, names = ["", "a", "b", "c", "d"], kind = pick(4), way = pick(3);
    const some = () => names.filter((x) => pick(3) && (x || pick(2))).sort(() => pick(3) - 1);
    const s = store({ is: names[pick(5)], names: some(), n: 0, on: !!pick(2) }), root = document.createElement("div");
    const options = () => s.names.map((x) => (kind & 1 ? html`<option key=${x} value=${x}>${x}</option>` : html`<option value=${x}>${x}</option>`));
    const save = (e: any) => { s.is = e.target.value; };
    const group = () => (kind & 2 ? html`<optgroup label="x">${options()}</optgroup>` : options());
    const draw = () => render(root, way === 0
      ? html`<select value=${s.is} @change=${save}>${group()}</select><input value=${s.is} @change=${save} /><input type="checkbox" ?checked=${s.on} @change=${(e) => { s.on = e.target.checked; }} />${s.n}`
      : way === 1 ? html`<select .value=${s.is} @change=${save}>${group()}</select><input .value=${s.is} @change=${save} /><input type="checkbox" .checked=${s.on} @change=${(e) => { s.on = e.target.checked; }} />`
      : html`<textarea value=${s.is} @change=${save}></textarea>${s.n}${s.names.map((x) => html`<input type="radio" key=${x} name="r" value=${x} ?checked=${s.is === x} @change=${save} />`)}<input type="checkbox" ?checked=${s.on} @change=${(e) => { s.on = e.target.checked; }} />`);
    const log: string[] = [];
    draw();
    document.body.append(root);
    for (let step = 0; step < 12; step++) {
      const what = pick(7), select = root.querySelector("select"), text = root.querySelector<HTMLInputElement>("input:not([type]),textarea")!, box = root.querySelector<HTMLInputElement>("[type=checkbox]")!, radios = Array.from(root.querySelectorAll<HTMLInputElement>("[type=radio]"));
      if (what === 0) s.is = names[pick(5)];
      else if (what === 1) s.names = some();
      else if (what === 2) { s.names = some(); s.is = names[pick(5)]; }
      else if (what === 3) box.click();
      else if (what === 4) s.on = !s.on;
      else if (what === 5) { text.value = names[pick(5)]; text.dispatchEvent(new Event("change")); }
      else if (select?.options.length) { select.selectedIndex = pick(select.options.length); select.dispatchEvent(new Event("change")); }
      else if (radios.length) radios[pick(radios.length)].click();
      if (pick(3) === 0) s.n++;
      log.push(`${what}: ${s.is} of [${s.names}] ${s.on}`);
      draw();
      const want = s.names.includes(s.is) ? s.is : "";
      const shown = [root.querySelector("select")?.value ?? want, root.querySelector<HTMLInputElement>("input:not([type]),textarea")!.value, root.querySelector<HTMLInputElement>("[type=checkbox]")!.checked, root.querySelector<HTMLInputElement>("[type=radio]:checked")?.value ?? (way === 2 ? null : 0)];
      expect(shown, `program ${seed}, way ${way}, kind ${kind}: ${log.join(" | ")}`).toEqual([want, s.is, s.on, way === 2 ? (s.names.includes(s.is) ? s.is : null) : 0]);
    }
    root.remove();
  }
});
