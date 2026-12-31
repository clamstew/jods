// The page of components.mjs
import { store, computed } from "jods";
import { define, JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
let n = 1; const pick = (most) => (n = (n * 48271) % 2147483647) % most;
let app, runs = 0; const kinds = ["text", "sum", "kids", "html", "svg", "none"];
const row = (d = 0) => ({ id: ++row.id, t: pick(5), kind: kinds[pick(6)], on: !pick(2), kids: d < 2 ? Array.from({ length: pick(3) }, () => row(d + 1)) : [] }); row.id = 0;
/** A component that gets its item as a property */
class Item extends JodsElement { static props = { item: null, depth: 0 }; onconnect() { this.mine = store({ n: 0 }); }
  render() { runs++; const { item, depth } = this; if (!item) return html`<i>nothing</i>`;
    return html`<b class=${item.on ? "on" : "off"} ?hidden=${item.t === 4} title=${item.t === 3 ? null : item.t}>${item.t}</b>${part(item)}${depth < 3 ? item.kids.map((k) => html`<x-item key=${k.id} .item=${k} .depth=${depth + 1}></x-item>`) : ""}`; } }
const part = (i) => i.kind === "text" ? `${i.t} text` : i.kind === "sum" ? app.sum : i.kind === "kids" ? i.kids.length : i.kind === "html" ? html`<u>${i.on ? html`<s>${i.t}</s>` : "off"}</u>` : i.kind === "svg" ? html`<svg><circle r=${i.t} /></svg>` : null;
customElements.define("x-item", Item);
/** The short form, with an attribute and children of the page */
define("x-count", { of: "rows" }, ({ of }) => html`<em>${of}: ${app[of]?.length ?? "-"}</em>`);
/** Lists in all three ways, one component that comes and goes, and one place with two templates in turns */
define("x-app", () => html`<h1>${app.title} ${app.sum}</h1>${app.show ? html`<x-count of=${app.which}></x-count>` : null}
  <ul>${app.rows.map((r) => html`<li key=${r.id}><x-item .item=${r}></x-item></li>`)}</ul><ol>${app.other.map((r) => html`<li>${r.t}<x-item .item=${r}></x-item></li>`)}</ol>
  ${app.show ? html`<p>${app.rows[0]?.t}</p>` : html`<p class="x">${app.pick?.t} ${app.pick?.kids.map((k) => k.t).join()}</p>`}<x-item .item=${app.pick}></x-item><small>${app.tags}</small><x-list .list=${app.other} .tags=${app.tags}></x-list>`);
/** Lists as they are, without map(), and a list from the parent */
define("x-list", { list: [], tags: [] }, ({ list, tags }) => html`<q>${tags}</q>${list.map((r) => html`<dt>${r.t}</dt>`)}`);
class Rows extends JodsElement { render() { return html`<div>${app.rows.filter((r) => r.on).map((r) => html`<span key=${r.id}>${r.t}</span>`)}</div>`; } } customElements.define("x-rows", Rows);
const text = (e) => [...e.childNodes].map((c) => c.nodeType === 3 ? c.data.replace(/\s+/g, " ") : c.nodeType === 1 ? `<${c.localName}${[...c.attributes].map((x) => ` ${x.name}=${x.value}`).sort().join("")}>${text(c)}</${c.localName}>` : "").join(""), tick = () => new Promise((d) => queueMicrotask(() => queueMicrotask(() => queueMicrotask(d)))), wait = () => new Promise((d) => setTimeout(d));
const out = []; let programs = 0, steps = 0;
const every = (l, f) => l.forEach((r) => (f(r), every(r.kids, f)));
window.run = async () => {
  const [from, ms, only] = window.FROM, end = Date.now() + ms;
  for (let seed = only || from; only ? seed === only : Date.now() < end && out.length < 4; seed++) {
    n = (seed * 7919) % 2147483647; row.id = 0; programs++;
    app = store({ title: "a", rows: [row(), row()], other: [row()], pick: null, tags: ["a", "b"], show: true, which: "rows", sum: computed(function () { return this.rows.reduce((a, r) => a + (r.on ? r.t : 0), 0); }) });
    const h = history(app), root = document.createElement("main"); document.body.append(root); root.innerHTML = "<x-app></x-app><x-rows></x-rows><section></section>"; const [one, two, spare] = root.children, log = []; let was = new Map();
    const any = () => { const l = []; every([...app.rows, ...app.other], (r) => l.push(r)); return l[pick(l.length || 1)]; }, lists = () => [app.rows, app.other, any()?.kids ?? app.rows][pick(3)];
    const acts = { t: () => { const r = any(); if (r) r.t = pick(5); }, on: () => { const r = any(); if (r) r.on = !r.on; }, kind: () => { const r = any(); if (r) r.kind = kinds[pick(6)]; }, push: () => lists().push(row(1)), front: () => lists().unshift(row(1)), out: () => { const l = lists(); l.splice(pick(l.length + 1), 1 + pick(2)); }, turn: () => lists().reverse(), sort: () => lists().sort((a, b) => a.t - b.t), move: () => { const l = lists(); if (l.length > 1) l.splice(pick(l.length), 0, ...l.splice(pick(l.length), 1)); }, swap: () => { const l = lists(); if (l.length > 1) [l[0], l[l.length - 1]] = [l[l.length - 1], l[0]]; }, filter: () => (app.rows = app.rows.filter((r) => r.t)), again: () => (app.rows = JSON.parse(JSON.stringify(app.rows))), pick: () => (app.pick = pick(3) ? any() ?? null : null), show: () => (app.show = !app.show), which: () => (app.which = ["rows", "other", "nope"][pick(3)]), title: () => (app.title = "ab<&"[pick(4)]), across: () => { const r = app.rows.pop(); if (r) app.other.push(r); }, clear: () => (lists().length = 0),
      tag: () => app.tags.push("t" + pick(9)), tagOut: () => app.tags.splice(pick(3), 1), tagIn: () => { if (app.tags.length) app.tags[0] = "n" + pick(9); }, tags: () => (app.tags = app.tags.filter(() => pick(3))), tagTurn: () => app.tags.reverse(),
      undo: () => h.undo(), redo: () => h.redo(), away: () => { (one.isConnected ? one : two).remove(); }, back: () => { if (!one.isConnected) root.prepend(one); if (!two.isConnected) root.append(two); }, place: () => spare.append(pick(2) ? one : two) }, names = Object.keys(acts);
    for (let step = 0; step < 25; step++) {
      const before = log.length; for (let k = 1 + pick(3); k--; ) { const name = names[pick(names.length)]; log.push(name); acts[name](); }
      pick(3) ? await tick() : await wait(); steps++;
      // A row with a key stays the same element. Not with undo() in the same turn: that draws what was before it
      const same = !log.slice(before).some((x) => /do$/.test(x));
      if (one.isConnected) { const now = new Map(app.rows.map((r, i) => [r.id, one.querySelector("ul").children[i]])); now.forEach((li, id) => same && was.has(id) && was.get(id) !== li && out.push(`WRONG seed ${seed} step ${step}: row ${id} is another element now, rows ${app.rows.map((r) => r.id)}, before ${[...was.keys()]}: ${log.slice(-7).join(" | ")}`)); was = now; }
      else if (!same) for (const [id, li] of was) if (li?.parentNode !== one.querySelector("ul")) was.delete(id); // undo() took the row off the page, and then the app left it: when it comes back, the row is a new one
      for (const e of [one, two]) { if (!e.isConnected) continue; const fresh = document.createElement(e.localName), box = document.body.appendChild(document.createElement("aside")); box.append(fresh); await tick(); const a = text(e), b = text(fresh); box.remove();
        if (a !== b) { let at = 0; while (a[at] === b[at]) at++; out.push(`WRONG seed ${seed} step ${step}, ${e.localName}: ${log.slice(-7).join(" | ")}\n   is  …${a.slice(Math.max(0, at - 50), at + 90)}\n   not …${b.slice(Math.max(0, at - 50), at + 90)}`); step = 99; break; } }
    }
    h.destroy(); root.remove(); if (!(programs % 20)) await wait();
  }
  out.push(`${programs} programs, ${steps} steps, ${runs} drawings of an item, ${out.length} wrong`); return out;
};
