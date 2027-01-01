import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { uid } from "./calc.js";
import { t } from "./i18n.js";
import { moveBy, moveTo, shop } from "./stores.js";
import { focusIn } from "./ui.js";

// What is dragged: { kind, id, from }, a list of the shop
let dragged = null;
const drag = (kind, id, from) => e => { dragged = { kind, id, from }; e.dataTransfer?.setData("text/plain", id); e.stopPropagation(); };
const over = kind => e => { if (dragged?.kind === kind) e.preventDefault(); };
const drop = (kind, list, before) => e => {
  if (dragged?.kind !== kind) return;
  e.preventDefault();
  e.stopPropagation();
  moveTo(dragged.from, dragged.id, list, before);
  dragged = null;
};

class BoardCard extends JodsElement {
  static props = { card: null, section: null };
  state = store({ more: false, text: "" });
  addSub() {
    if (!this.state.text.trim()) return;
    this.card.subs.push({ id: uid(), text: this.state.text.trim(), done: false });
    this.state.text = "";
  }
  render({ card, section, state }) {
    const at = shop.board.findIndex(s => s.id === section.id);
    const next = shop.board[at + 1];
    return html`<div class="card" draggable="true" @dragstart=${drag("card", card.id, section.cards)} @dragover=${over("card")} @drop=${drop("card", section.cards, card.id)}>
      <input class="done" type="checkbox" .checked=${card.done} @change=${() => card.done = !card.done} />
      <input class="text" .value=${card.text} @input=${e => card.text = e.target.value} />
      <span class="progress">${card.subs.filter(s => s.done).length}/${card.subs.length}</span>
      <button class="more" aria-expanded=${state.more} @click=${() => state.more = !state.more}>…</button>
      <button class="up" @click=${() => moveBy(section.cards, card, -1)}>${t("act.up")}</button>
      <button class="right" ?disabled=${!next} @click=${() => { moveTo(section.cards, card.id, next.cards); focusIn(document, `[data-id="${card.id}"] .right`); }}>→</button>
      <button class="x" @click=${() => section.cards = section.cards.filter(c => c.id !== card.id)}>×</button>
      <ul class="subs" @dragover=${over("sub")} @drop=${drop("sub", card.subs)}>${card.subs.map(sub => html`<li key=${sub.id} data-id=${sub.id} draggable="true" @dragstart=${drag("sub", sub.id, card.subs)} @dragover=${over("sub")} @drop=${drop("sub", card.subs, sub.id)}>
        <input type="checkbox" .checked=${sub.done} @change=${e => sub.done = e.target.checked} /><span>${sub.text}</span></li>`)}</ul>
      ${state.more && html`<form @submit=${() => this.addSub()}><input class="sub-text" .value=${state.text} @input=${e => state.text = e.target.value} /><button>+</button></form>`}
    </div>`;
  }
}
BoardCard.define("board-card");

class BoardSection extends JodsElement {
  static props = { section: null };
  render({ section }) {
    const add = e => {
      const field = e.target.elements.text;
      if (field.value.trim()) section.cards.push({ id: uid(), text: field.value.trim(), done: false, subs: [] });
      e.target.reset();
    };
    return html`<h2><input class="section-name" .value=${section.name} @input=${e => section.name = e.target.value} /> <b>${section.cards.length}</b>
        <button class="open" @click=${() => section.open = !section.open}>${section.open ? "▾" : "▸"}</button>
        <button class="left" @click=${() => moveBy(shop.board, section, -1)}>←</button></h2>
      ${section.open ? html`<div class="cards" @dragover=${over("card")} @drop=${drop("card", section.cards)}>${section.cards.map(card => html`<board-card key=${card.id} data-id=${card.id} .card=${card} .section=${section}></board-card>`)}</div>
        <form class="new-card" @submit=${add}><input name="text" /><button>+</button></form>` : html`<p>${section.cards.map(c => c.text).join(", ")}</p>`}`;
  }
}
BoardSection.define("board-section");
export const boardPage = () => html`<main class="board"><h1>${t("nav.board")}</h1>
  ${shop.board.map(section => html`<board-section key=${section.id} data-id=${section.id} .section=${section}></board-section>`)}
  <button class="add-section" @click=${() => shop.board.push({ id: uid(), name: `List ${shop.board.length + 1}`, open: true, cards: [] })}>${t("act.add")}</button></main>`;
