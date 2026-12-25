// Attacks "rows that draw alone": many ways to write a list, random changes, and after each step the element
// must look like a new element of the same class that has just drawn everything. Compares nodes, attributes, value, checked.
import { store, computed } from "jods"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html"; import { batch } from "jods/batch"; import { history } from "jods/history";
define("x-cell", class extends JodsElement { static props = { row: null, on: false, n: 0 }; render({ row, on, n }) { return html`<q class=${on ? "on" : ""}>${row?.label}${n}</q>`; } });
const li = (r, i) => html`<li key=${r.id}>${i} ${r.label} ${r.n}</li>`;
const one = (r) => html`<li key=${r.id}>${r.label}${r.done ? html`<s>${r.n}</s>` : r.n}</li>`, two = ({ id, label }, i) => html`<li key=${id}>${i}${label}${data?.selected === id ? "*" : ""}<input .value=${label}></li>`, three = (r, i, all) => (r.done ? null : html`<i>${all.length}${all[i + 1]?.label}${r.tags.length}</i>`);
let data; // the store of this program
let editing = 0; // a module variable: only seen after update()
export const shapes = {
  plain: (s) => html`<ul>${s.rows.map((r) => html`<li key=${r.id} class=${r.id === s.selected ? "on" : ""}>${r.label}</li>`)}</ul>`,
  outer: (s) => { const { selected, title } = s, n = s.rows.length; return html`${s.rows.map((r, i) => html`<li key=${r.id} class=${r.id === selected ? "on" : ""}>${title}${i + 1}/${n} ${r.label}</li>`)}`; },
  filter: (s) => html`<ul>${s.rows.filter((r) => !r.done).map(li)}</ul>`,
  slice: (s) => html`<ul>${s.rows.slice(1, 5).map(li)}</ul>`,
  sorted: (s) => html`<ul>${s.rows.toSorted((a, b) => a.n - b.n || a.id - b.id).map(li)}</ul>`,
  spreadSort: (s) => html`<ul>${[...s.rows].sort((a, b) => a.n - b.n || a.id - b.id).map(li)}</ul>`,
  reversed: (s) => html`<ul>${s.rows.map(li).reverse()}</ul>`,
  mutated: (s) => { const out = s.rows.map(li); out.push(html`<li key="end">end</li>`); out.shift(); return html`<ul>${out}</ul>`; },
  sortedOut: (s) => { const out = s.rows.map((r) => ({ n: r.n, id: r.id, t: r.label })); out.sort((a, b) => a.n - b.n || a.id - b.id); return html`${out.map((o) => html`<b>${o.t}</b>`)}`; },
  computedList: (s) => html`<ul>${s.open.map(li)}</ul>${s.total}`,
  nested: (s) => html`${s.rows.map((r, i) => html`<div key=${r.id}>${r.tags.map((t) => html`<b class=${r.done ? "d" : ""}>${t.name}${i}</b>`)}${r.tags.filter((t) => t.name > "t4").map((t) => t.name)}</div>`)}`,
  twice: (s) => { const out = s.rows.map(li); return html`<ul>${out}</ul><ol>${out}</ol>${s.rows.map((r) => r.label)}`; },
  part: (s) => { const out = s.rows.map((r) => html`<i>${r.label}</i>`); return html`${out}<hr>${s.rows.map(li)}${[out.length, "x"]}`; },
  spread: (s) => html`<ul>${[html`<li>head</li>`, ...s.rows.map(li)]}</ul>`,
  shownAndSliced: (s) => { const out = s.rows.map((r) => html`<i>${r.label}</i>`); return html`<p>${out}</p><b>${out.slice(0, 2)}</b>`; },
  noKey: (s) => html`${s.rows.map((r) => html`<p>${r.label}<input .value=${r.label}><input type="checkbox" .checked=${r.done}></p>`)}`,
  same: (s) => html`${s.rows.concat(s.rows.slice(0, 1)).map((r, i) => html`<p>${i}${r.label}</p>`)}`,
  neighbour: (s) => html`${s.rows.map((r, i, all) => html`<p key=${r.id}>${i && all[i - 1].n === r.n ? "same" : r.n}${all.length}${s.rows[i + 1]?.label}</p>`)}`,
  mixed: (s) => html`<div>${s.rows.map((r) => (r.n < 20 ? null : r.n < 40 ? r.label : r.n < 60 ? [html`<b>${r.label}</b>`, r.id] : r.done ? html`<s>${r.label}</s>` : html`<u key=${r.id}>${r.label}</u>`))}</div>`,
  elements: (s, el) => html`${s.rows.map((r, i) => html`<x-cell key=${r.id} .row=${r} .on=${r.done} n=${i}></x-cell>`)}${el.pick}`,
  fields: (s, el) => html`${s.rows.map((r) => html`<p key=${r.id} class=${r.id === el.pick ? "p" : ""}>${r.id === editing ? "E" : ""}${el.size} ${r.label}</p>`)}`,
  throws: (s) => html`${s.rows.map((r) => { if (r.label === "x7") throw new Error("planned"); return html`<p key=${r.id}>${r.label}</p>`; })}`,
  strings: (s) => html`<p title=${s.rows.map((r) => r.label).join()} class="a ${s.rows.map((r) => r.n)}">${Math.max(0, ...s.rows.map((r) => r.n))} ${s.rows.map((r) => r.n).filter((n) => n > 50).length}</p>`,
  keys: (s) => html`${Object.keys(s.byId).map((k) => html`<p key=${k}>${k}${s.byId[k].label}</p>`)}${Object.values(s.byId).map((v) => v.n)}${"a1" in s.byId ? "yes" : ""}`,
  spreadRow: (s) => html`${s.rows.map((r) => { const { label, ...rest } = r; return html`<p key=${r.id}>${label}${JSON.stringify(rest)}</p>`; })}`,
  helper: (s) => { const cell = (v) => html`<td>${v}</td>`, line = (r) => html`<tr key=${r.id}>${cell(r.label)}${["n", "id"].map((k) => cell(r[k]))}</tr>`; return html`<table><tbody>${s.rows.map(line)}</tbody></table>`; },
  child: (s) => html`<section>${s.title}${s.meta.on ? s.rows.map((r) => html`${r.label}<br>`) : html`<em>${s.rows.map((r) => r.n)}</em>`}</section>`,
  rest: (s) => html`${s.rows.map((r, i) => html`${i ? ", " : ""}${r.label}`)}`,
  // A row function outside of render(): its rows are drawn alone or kept.
  mine: (s) => html`<ul>${s.rows.map(one)}</ul>${s.selected}`,
  mineSelected: (s) => html`<ul>${s.rows.filter((r) => r.n > 20).map(two)}</ul><ol>${s.rows.map(one)}</ol>`,
  mineMixed: (s) => html`${s.meta.on ? s.rows.map(one) : s.title}${s.rows.map(three)}<p>${s.rows.map(one).slice(1, 3)}</p>`,
  mineField: (s, el) => (el.line ||= (r) => html`<p>${r.id === el.pick ? "P" : ""}${el.size}${r.label}${r.tags.map((t) => html`<b>${t.name}</b>`)}</p>`, html`${s.rows.toReversed().length}${s.rows.map(el.line)}`),
  mineCopies: (s) => { const l = s.rows.map(two); return html`${l}<hr>${l.toReversed()}${l.length ? l[0] : ""}`; },
  // Written so that a row uses or changes something no list sees. Known to be wrong when a row draws alone.
  sum: (s) => { let sum = 0; return html`${s.rows.map((r) => { sum += r.n; return html`<p>${sum}</p>`; })}`; },
  untold: (s, el) => html`${s.rows.map((r) => html`<p key=${r.id}>${el.quiet}${r.label}</p>`)}`,
};
let seed = 1; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; }; let ids = 0;
const row = () => ({ id: ++ids, label: "x" + rnd(12), n: rnd(100), done: !rnd(3), tags: Array.from({ length: rnd(3) }, () => ({ name: "t" + rnd(9) })) });
const look = (n) => n.nodeType === 3 ? n.data : n.nodeType === 8 ? "" : n.nodeType === 1
  ? `<${n.localName}${[...n.attributes].map((a) => ` ${a.name}="${a.value}"`).sort().join("")}${n.localName === "input" ? ` value:${n.value} checked:${n.checked}` : ""}>${[...n.childNodes].map(look).join("")}</>` : [...n.childNodes].map(look).join("");
const tick = async () => { for (let i = 0; i < 25; i++) await null; };
let made = 0;
window.fuzz = async (name, programs, steps, from = 1) => {
  const errors = []; console.error = (...a) => { const t = String(a[0]?.stack || a[0]); if (!t.includes("planned")) errors.push(t); };
  const App = class extends JodsElement { static props = { size: 1 }; pick = 0; render() { return shapes[name](this.s, this); } }; const tag = "x-f" + made++; define(tag, App);
  for (let p = from; p < from + programs; p++) {
    seed = p * 7919 + 13; ids = 0; editing = 0; const rows = Array.from({ length: p % 5 ? rnd(8) : 30 }, row);
    const s = data = store({ rows, selected: 0, title: "T", meta: { on: true }, byId: { a1: row(), a2: row() } });
    s.open = computed(() => s.rows.filter((r) => !r.done)); s.total = computed(() => s.rows.reduce((a, r) => a + r.n, 0));
    const past = history(s); const make = () => Object.assign(document.createElement(tag), { s });
    const el = make(); document.body.append(el); await tick(); const log = [];
    const some = (fn) => { if (s.rows.length) { const i = rnd(s.rows.length); fn(s.rows[i], i); } };
    const label = () => some((r) => { r.label = "x" + rnd(12); });
    const ops = {
      label, label2: label, label3: label, n: () => some((r) => { r.n = rnd(100); }), done: () => some((r) => { r.done = !r.done; }),
      tag: () => some((r) => { if (r.tags.length) r.tags[0].name = "t" + rnd(9); else r.tags.push({ name: "t" + rnd(9) }); }), tagDrop: () => some((r) => { r.tags = []; }),
      push: () => { s.rows.push(row()); }, unshift: () => { s.rows.unshift(row()); }, remove: () => some((r, i) => { s.rows.splice(i, 1); }), swap: () => some((a, i) => { const j = rnd(s.rows.length); s.rows[i] = s.rows[j]; s.rows[j] = a; }),
      replace: () => some((r, i) => { s.rows[i] = { ...row(), id: r.id }; }), mapped: () => { const k = rnd(5); s.rows = s.rows.map((r, i) => (i === k ? { ...r, label: "m" + rnd(9) } : r)); },
      all: () => { s.rows = [row(), row(), row()]; }, select: () => some((r) => { s.selected = r.id; }), title: () => { s.title = "T" + rnd(9); }, meta: () => { s.meta.on = !s.meta.on; },
      byId: () => { s.byId["a" + rnd(5)] = row(); }, byIdEdit: () => { const k = Object.keys(s.byId); if (k.length) s.byId[k[rnd(k.length)]].label = "b" + rnd(9); }, byIdDrop: () => { delete s.byId["a" + rnd(5)]; },
      extra: () => some((r) => { if (r.extra) delete r.extra; else r.extra = 1; }), size: () => { el.size = rnd(9); }, pick: () => { el.pick = s.rows[0]?.id; el.update(); }, module: () => { editing = s.rows[1]?.id; el.update(); },
      batch: () => batch(s, () => { some((r) => { r.label = "b" + rnd(9); }); some((r) => { r.n = 5; }); s.rows.push(row()); }), undo: () => (past.undo || past.back).call(past), redo: () => (past.redo || past.forward).call(past),
      detach: () => { el.remove(); some((r) => { r.label = "d" + rnd(9); }); document.body.append(el); }, assign: () => { Object.assign(s, { title: "S" + rnd(9), rows: [...s.rows] }); },
      ...(name === "untold" ? { quiet: () => { el.quiet = rnd(9); } } : {}),
    }, names = Object.keys(ops);
    for (let k = 0; k < steps; k++) {
      for (let n = 1 + rnd(2); n--; ) { const o = names[rnd(names.length)]; log.push(o); ops[o](); }
      await tick();
      const again = make(); again.pick = el.pick; again.size = el.size; again.quiet = el.quiet; document.body.append(again); await tick(); const want = look(again), got = look(el); again.remove();
      // After an error in render() the last good picture stays, today too: compare only when a new element can draw.
      if ((want !== got && !(name === "throws" && s.rows.some((r) => r.label === "x7"))) || errors.length) return { ok: false, program: p, step: k, log: log.slice(-5).join(), want: want.slice(0, 400), got: got.slice(0, 400), errors: errors.slice(0, 1) };
    }
    el.remove(); past.destroy?.();
  }
  return { ok: true };
};
window.shapes = Object.keys(shapes);
