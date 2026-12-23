/**
 * Random programs against the DOM.
 *
 * A page with nested keyed lists, one object shown in two lists, a
 * computed and a conditional is changed at random. After each repaint the
 * DOM must equal the HTML written out from scratch, and every row that
 * stayed in a list must still be the same DOM node.
 *
 * Usage: node test/fuzz-dom.ts [programs=150] [steps=80] [firstSeed=1]
 */
import "./dom.ts";
import assert from "node:assert/strict";
import { store, computed, batch, settled, json, raw } from "../src/core.ts";
import { html, each, mount } from "../src/html.ts";
import { rng } from "./rng.ts";

let ids = 0;

async function program(seed: number, steps: number) {
  const r = rng(seed);
  const word = () => "w" + r.int(30);
  const kid = () => ({ id: ++ids, text: word() });
  const row = () => ({
    id: ++ids, text: word(), done: r.chance(0.3),
    tags: Array.from({ length: r.int(3) }, word),
    kids: Array.from({ length: r.int(3) }, kid),
  });
  // Half the programs add a computed that reads every row. Then each row has
  // two readers and the renderer must fall back to checking all of them.
  const withComputed = seed % 2 === 0;
  const s: any = store({
    title: "t", sel: 0,
    rows: Array.from({ length: r.int(6) }, row),
    other: Array.from({ length: r.int(3) }, row),
    ...(withComputed ? { done: computed((s: any) => s.rows.filter((x: any) => x.done).length) } : {}),
  });
  const el = document.createElement("div");
  const view = mount(el, () => html`
    <h1>${s.title}</h1>
    <ul class="main">${each(s.rows, (x: any, i: number) => html`
      <li class=${x.id === s.sel ? "sel" : ""} data-i=${i}>${x.text}${x.done ? html`<b>done</b>` : null}<span>${x.tags.map((t: string) => html`<i>${t}</i>`)}</span><ol>${each(x.kids, (k: any) => html`<li>${k.text}</li>`)}</ol></li>`)}</ul>
    <ul class="other">${each(s.other, (x: any) => html`<li>${x.text}:${x.kids.length}</li>`)}</ul>
    ${withComputed ? html`<p>${s.done}</p>` : null}
    ${s.rows.length === 0 ? html`<em>empty</em>` : null}`);
  const expected = () => {
    const d = json(s);
    return (
      `<h1>${d.title}</h1><ul class="main">` +
      d.rows.map((x: any, i: number) =>
        `<li class="${x.id === d.sel ? "sel" : ""}" data-i="${i}">${x.text}${x.done ? "<b>done</b>" : ""}<span>${x.tags.map((t: string) => `<i>${t}</i>`).join("")}</span><ol>${x.kids.map((k: any) => `<li>${k.text}</li>`).join("")}</ol></li>`).join("") +
      `</ul><ul class="other">` + d.other.map((x: any) => `<li>${x.text}:${x.kids.length}</li>`).join("") + `</ul>` +
      (withComputed ? `<p>${d.done}</p>` : "") + (d.rows.length === 0 ? "<em>empty</em>" : "")
    );
  };
  const clean = () => el.innerHTML.replace(/<!---->/g, "");
  let nodes = new Map<any, Element>();
  const check = (step: number, what: string) => {
    const where = `seed ${seed} step ${step} after ${what}`;
    assert.equal(clean(), expected(), where);
    const lis = el.querySelector("ul.main")!.children;
    const next = new Map<any, Element>();
    const items = raw(s.rows);
    const twice = new Set(items.filter((x: any, i: number) => items.indexOf(x) !== i));
    items.forEach((x: any, i: number) => {
      if (twice.has(x)) return;
      next.set(x, lis[i]);
      if (nodes.has(x)) assert.equal(lis[i], nodes.get(x), where + ": row " + i + " lost its DOM node");
    });
    nodes = next;
  };
  const anyRow = () => (r.chance(0.7) || !s.other.length ? s.rows : s.other)[r.int(Math.max(1, (r.chance(0.7) ? s.rows : s.other).length))];
  const op = (): string => {
    const list = r.chance(0.75) ? s.rows : s.other;
    const x = anyRow();
    switch (r.int(22)) {
      case 0: if (x) x.text = word(); return "row text";
      case 1: if (x) x.done = !x.done; return "row done";
      case 2: list.push(row()); return "push";
      case 3: list.unshift(row()); return "unshift";
      case 4: list.splice(r.int(list.length + 1), r.int(3), row()); return "splice";
      case 5: list.splice(r.int(list.length + 1), 1); return "remove";
      case 6: if (list.length > 1) { const i = r.int(list.length), j = r.int(list.length); batch(() => { const a = list[i]; list[i] = list[j]; list[j] = a; }); } return "swap";
      case 7: list.sort((a: any, b: any) => a.text.localeCompare(b.text) || a.id - b.id); return "sort";
      case 8: list.reverse(); return "reverse";
      case 9: if (x) x.tags.push(word()); return "tag push";
      case 10: if (x && x.tags.length) x.tags[r.int(x.tags.length)] = word(); return "tag set";
      case 11: if (x) x.tags.pop(); return "tag pop";
      case 12: if (x) x.kids.push(kid()); return "kid push";
      case 13: if (x && x.kids.length) x.kids[r.int(x.kids.length)].text = word(); return "kid text";
      case 14: if (x) x.kids.splice(r.int(x.kids.length + 1), 1); return "kid remove";
      case 15: if (x && x.kids.length > 1) x.kids.reverse(); return "kid reverse";
      case 16: s.sel = s.rows.length ? s.rows[r.int(s.rows.length)].id : 0; return "select";
      case 17: s.title = word(); return "title";
      case 18: if (x) (r.chance(0.5) ? s.other : s.rows).push(x); return "same row in two places";
      case 19: if (r.chance(0.3)) s.rows = r.chance(0.5) ? [] : Array.from({ length: r.int(4) }, row); return "replace list";
      case 20: if (s.rows.length) s.other.push(s.rows.shift()); return "move row to other list";
      default:
        try { batch(() => { op(); op(); throw new Error("stop"); }); } catch (e: any) { if (e.message !== "stop") throw e; }
        return "throwing batch";
    }
  };
  check(0, "start");
  for (let i = 1; i <= steps; i++) {
    const what = [op()];
    for (let k = r.int(3); k > 0; k--) what.push(op());
    await settled();
    check(i, what.join(", "));
  }
  view.dispose();
}

const [programs = 150, steps = 80, firstSeed = 1] = process.argv.slice(2).map(Number);
const t0 = Date.now();
for (let seed = firstSeed; seed < firstSeed + programs; seed++) await program(seed, steps);
console.log(`fuzz-dom: ${programs} programs x ${steps} steps passed in ${Date.now() - t0} ms`);
