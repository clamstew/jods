import { computed, json, onUpdate, store } from "jods";
import { define, JodsElement } from "jods/element";
import { h } from "jods/h";
import { html, render } from "jods/html";
import { reconcileList } from "jods/list";
import { uid } from "./calc.js";
import { money, t } from "./i18n.js";
import { freshDesk, shop } from "./stores.js";

const desk = () => shop.desk;
const names = computed(() => Object.keys(desk().budget));
const most = computed(() => Math.max(1, ...Object.values(desk().budget).flatMap(b => [b.plan, b.real])));

// A chart: svg, with rows and optional parts in it
define("budget-chart", () => html`<svg width="300" height="80" viewBox="0 0 300 80">
  ${names().map((name, i) => { const b = desk().budget[name]; return html`<g key=${name} transform="translate(${i * 30} 0)">
    <rect class="plan" x="2" width="10" y=${80 - (b.plan / most()) * 70} height=${(b.plan / most()) * 70} fill="#aaa"></rect>
    <rect class="real" x="14" width="10" y=${80 - (b.real / most()) * 70} height=${(b.real / most()) * 70} fill=${b.real > b.plan ? "red" : "green"}></rect>
    ${b.hint ? html`<text y="10">${b.hint}</text>` : null}</g>`; })}</svg>`);

const number = field => (field.value === "" ? 0 : Number(field.value));
class BudgetTable extends JodsElement {
  render() {
    return html`<table class="budget">${Object.entries(desk().budget).map(([name, b]) => html`<tr key=${name} data-month=${name}><th>${name}</th>
      <td><input class="plan" type="number" .value=${b.plan} @input=${e => b.plan = number(e.target)} /></td>
      <td><input class="real" type="number" .value=${b.real} @input=${e => b.real = number(e.target)} /></td>
      <td>${"hint" in b ? html`<input class="hint" .value=${b.hint} @input=${e => b.hint = e.target.value} /><button class="no-hint" @click=${() => delete b.hint}>×</button>` : html`<button class="hint" @click=${() => b.hint = "!"}>?</button>`}</td>
      <td><button class="x" @click=${() => delete desk().budget[name]}>×</button></td></tr>`)}</table>
      <button class="add-month" @click=${() => desk().budget[`M${1 + Math.max(0, ...names().map(n => +n.slice(1)))}`] = { plan: 10, real: 0 }}>+</button>`;
  }
}
BudgetTable.define("budget-table");

// A table of numbers: lists in a list, without ids
class PriceGrid extends JodsElement {
  render() {
    const grid = desk().grid;
    return html`<table class="grid">${grid.map((row, y) => html`<tr>${row.map((cell, x) => html`<td><input type="number" .value=${cell} @input=${e => grid[y][x] = number(e.target)} /></td>`)}<th>${row.reduce((a, b) => a + b, 0)}</th></tr>`)}</table>
      <button class="row" @click=${() => grid.push(Array.from({ length: grid[0]?.length ?? 2 }, () => 1))}>row</button>
      <button class="col" @click=${() => grid.forEach((row, y) => row.push(y))}>col</button>
      <button class="no-col" @click=${() => grid.forEach(row => row.length > 1 && row.pop())}>-col</button>
      <button class="no-row" @click=${() => { if (grid.length > 1) grid.shift(); }}>-row</button>
      <button class="turn" @click=${() => desk().grid = grid[0].map((_, x) => grid.map(row => row[x]))}>turn</button>
      <button class="order" @click=${() => grid.sort((a, b) => a[0] - b[0])}>order</button>
      <button class="double" @click=${() => { for (const row of grid) for (const x in row) row[x] *= 2; }}>×2</button>`;
  }
}
PriceGrid.define("price-grid");

// Made by hand, with jods/h and jods/list
const all = ["red", "blue", "green", "x"];
class FlagList extends JodsElement {
  build(root) {
    this.list = h("ul", { class: "flags" });
    root.append(this.list, h("div", null, all.map(flag => h("button", { class: `flag-${flag}`, onclick: () => { const at = desk().flags.indexOf(flag); if (at < 0) desk().flags.push(flag); else desk().flags.splice(at, 1); } }, flag))));
  }
  render() {
    reconcileList(this.list, desk().flags, flag => flag, (flag, i, node) => { node ??= h("li", { "data-flag": flag }); node.textContent = `${i + 1} ${flag}`; return node; });
  }
}
FlagList.define("flag-list");

// Notes for each customer: an object of lists
class CustomerNotes extends JodsElement {
  state = store({ who: "c1", text: "" });
  add() {
    const { who, text } = this.state;
    if (!text.trim()) return;
    (desk().notes[who] ??= []).push({ id: uid(), text: text.trim() });
    this.state.text = "";
  }
  drop(who, id) {
    const list = desk().notes[who];
    list.splice(list.findIndex(n => n.id === id), 1);
    if (!list.length) delete desk().notes[who];
  }
  render({ state }) {
    return html`<form class="note" @submit=${() => this.add()}>
      <select .value=${state.who} @change=${e => state.who = e.target.value}>${["c1", "c2", "c3"].map(id => html`<option value=${id}>${id}</option>`)}</select>
      <input .value=${state.text} @input=${e => state.text = e.target.value} /><button>+</button></form>
      <dl class="notes">${Object.entries(desk().notes).map(([who, list]) => html`<dt key=${who}>${who} ${list.length}</dt>
        ${list.map(note => html`<dd key=${note.id} data-id=${note.id}><input .value=${note.text} @input=${e => note.text = e.target.value} /><button class="x" @click=${() => this.drop(who, note.id)}>×</button></dd>`)}`)}</dl>`;
  }
}
CustomerNotes.define("customer-notes");

const panels = {
  chart: () => html`<budget-chart></budget-chart>`,
  budget: () => html`<budget-table></budget-table>`,
  grid: () => html`<price-grid></price-grid>`,
  flags: () => html`<flag-list></flag-list>`,
  notes: () => html`<customer-notes></customer-notes>`,
};
const swap = i => { const o = desk().order; [o[i], o[i + 1]] = [o[i + 1], o[i]]; };

// A plan can be there or not
define("plan-box", () => {
  const plan = desk().plan;
  return plan
    ? html`<ol class="plan">${plan.steps.map((step, i) => html`<li key=${step.id} data-id=${step.id}>${step.text} ${step.after ? html`<i>after ${plan.steps.find(s => s.id === step.after)?.text ?? "?"}</i>` : ""}<button class="after" @click=${() => step.after = plan.steps[i - 1]?.id ?? null}>after</button></li>`)}</ol>
      <button class="add-step" @click=${() => plan.steps.push({ id: uid(), text: `S${plan.steps.length + 1}`, after: plan.steps.at(-1)?.id ?? null })}>+</button>
      <button class="first-last" @click=${() => plan.steps.length > 1 && plan.steps.push(plan.steps.shift())}>↻</button>
      <button class="no-plan" @click=${() => desk().plan = null}>×</button>`
    : html`<button class="new-plan" @click=${() => desk().plan = { steps: [] }}>plan</button>`;
});

// A page to print, in a frame
const printed = doc => html`<h1>${doc.number}</h1><table>${doc.lines.map(l => html`<tr key=${l.id}><td>${l.text}</td><td>${l.qty}</td></tr>`)}</table><p>${money(shop.totals[doc.id].gross)}</p>`;
class PrintView extends JodsElement {
  onconnect() {
    this.stop = onUpdate(shop, () => {
      const view = shop.docs[0] && printed(shop.docs[0]); // read first, so that it is followed
      const body = this.querySelector("iframe")?.contentDocument?.body;
      if (body && view) render(body, view);
    });
  }
  ondisconnect() { this.stop(); }
  render() { return html`<iframe title="print" @load=${() => { const body = this.querySelector("iframe").contentDocument.body; if (shop.docs[0]) render(body, printed(shop.docs[0])); }}></iframe>`; }
}
PrintView.define("print-view");

export const deskPage = () => html`<main class="desk"><h1>${t("nav.desk")}</h1>
  <button class="fresh" @click=${() => Object.assign(desk(), freshDesk())}>fresh</button>
  ${desk().order.map((name, i) => html`<section key=${name} data-panel=${name}><h2>${name} ${i < desk().order.length - 1 ? html`<button class="swap" @click=${() => swap(i)}>↓</button>` : ""}</h2>${panels[name]()}</section>`)}
  <plan-box></plan-box><print-view></print-view></main>`;
export const deskText = () => JSON.stringify(json(desk()));
