// The page
import { flush, json } from "jods";
import { JodsElement, define } from "jods/element";
import { html } from "jods/html";
import * as data from "./data.js";
import { LABELS, board, columnOf, device, isFiltered, mine, nameOf, openCard, plan, server, view } from "./data.js";

const typed = (row, key) => event => (row[key] = event.target.value);
const submitText = save => event => {
  const text = event.target.elements.text.value.trim();
  if (text) save(text);
  event.target.reset();
};
const asDate = due => (due ? new Date(`${due}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

class PlanCard extends JodsElement {
  static props = { card: null, board: null };
  onconnect() {
    this.tabIndex = 0;
    this.draggable = true;
    const on = (type, fn) => this.addEventListener(type, fn, { signal: this.signal });
    on("dragstart", event => {
      event.dataTransfer.setData("text/plain", this.card.id);
      event.dataTransfer.effectAllowed = "move";
      view.dragged = this.card.id;
    });
    on("dragend", () => (view.dragged = null));
    on("keydown", event => this.pressed(event));
    on("dblclick", () => (view.cardId = this.card.id));
  }
  pressed(event) {
    if (event.target !== this) return;
    const { card, board } = this;
    if (event.key === "Enter") view.cardId = card.id;
    else if (event.key === "Delete") data.removeCard(board, card);
    else if (event.altKey && event.key.startsWith("Arrow")) {
      event.preventDefault();
      data.moveByKey(board, card, event.key);
      flush(); // in another column it is a new element
      document.querySelector(`plan-card[data-id="${card.id}"]`)?.focus();
    }
  }
  render({ card }) {
    const done = card.checklist.filter(item => item.done).length;
    return html`
      <b>${card.title || "(no title)"}</b>
      <button class="open" @click=${() => (view.cardId = card.id)}>Open</button>
      <button class="delete" aria-label="Delete ${card.title}" @click=${() => data.removeCard(this.board, card)}>×</button>
      <div>${card.labels.map(label => html`<span class="label">${label}</span>`)}</div>
      <small>
        ${card.due && html`<time datetime=${card.due}>${asDate(card.due)}</time>`}
        ${card.assignee && html`<i>${nameOf(card.assignee) || "somebody who left"}</i>`}
        ${card.checklist.length > 0 && html`<span class="count">${done}/${card.checklist.length}</span>`}
        ${card.notes && html`<span class="has-notes" title=${card.notes}>✎</span>`}
      </small>
    `;
  }
}
PlanCard.define("plan-card");

class PlanColumn extends JodsElement {
  static props = { column: null, board: null };
  drop(event, beforeId) {
    event.preventDefault();
    event.stopPropagation();
    if (view.dragged) data.moveCard(this.board, view.dragged, this.column.id, beforeId);
    view.dragged = null;
  }
  render({ column, board }) {
    const cards = data.cardsIn(board, column.id);
    const shown = cards.filter(data.matches);
    return html`
      <header>
        <input class="column-name" aria-label="Column name" .value=${column.name} @input=${typed(column, "name")} />
        <span class="number">${isFiltered() ? `${shown.length} of ${cards.length}` : cards.length}</span>
        <button class="left" @click=${() => data.moveRow(board.columns, column.id, -1)}>←</button>
        <button class="right" @click=${() => data.moveRow(board.columns, column.id, 1)}>→</button>
        <button class="delete-column" ?disabled=${board.columns.length < 2} @click=${() => data.removeColumn(board, column)}>×</button>
      </header>
      <ul @dragover=${event => event.preventDefault()} @drop=${event => this.drop(event)}>
        ${shown.map(
          card => html`<li key=${card.id} @dragover=${event => event.preventDefault()} @drop=${event => this.drop(event, card.id)}>
            <plan-card data-id=${card.id} .card=${card} .board=${board}></plan-card>
          </li>`
        )}
      </ul>
      <form class="add-card" @submit=${submitText(text => data.addCard(board, column.id, text))}>
        <input name="text" placeholder="New card" aria-label="New card" autocomplete="off" />
      </form>
    `;
  }
}
PlanColumn.define("plan-column");

class CardDialog extends JodsElement {
  close() {
    view.cardId = null;
  }
  fields(card, b) {
    const pick = event => {
      const now = [...event.target.selectedOptions].map(option => option.value);
      for (const label of LABELS) if (now.includes(label) !== card.labels.includes(label)) data.toggleLabel(card, label);
    };
    return html`<section key=${card.id}>
      <label>Title <input name="title" .value=${card.title} @input=${typed(card, "title")} /></label>
      <label>Notes <textarea name="notes" .value=${card.notes} @input=${typed(card, "notes")}></textarea></label>
      <label>Due <input name="due" type="date" .value=${card.due} @input=${typed(card, "due")} /></label>
      <label>Assignee
        <select name="assignee" .value=${card.assignee} @change=${typed(card, "assignee")}>
          <option value="">Nobody</option>
          ${plan.members.map(member => html`<option key=${member.id} value=${member.id}>${member.name}</option>`)}
          ${card.assignee && !nameOf(card.assignee) && html`<option value=${card.assignee}>somebody who left</option>`}
        </select>
      </label>
      <label>Column
        <select name="column" .value=${columnOf(b, card)} @change=${event => data.moveCard(b, card.id, event.target.value)}>
          ${b.columns.map(column => html`<option key=${column.id} value=${column.id}>${column.name}</option>`)}
        </select>
      </label>
      <label>Labels
        <select name="labels" multiple size="5" @change=${pick}>
          ${LABELS.map(label => html`<option .selected=${card.labels.includes(label)}>${label}</option>`)}
        </select>
      </label>
      <fieldset>
        <legend>Checklist</legend>
        <ol>
          ${card.checklist.map(
            item => html`<li key=${item.id} data-item=${item.id}>
              <input type="checkbox" .checked=${item.done} @change=${() => (item.done = !item.done)} />
              <input class="item-text" .value=${item.text} @input=${typed(item, "text")} />
              <button class="up" @click=${() => data.moveRow(card.checklist, item.id, -1)}>↑</button>
              <button class="down" @click=${() => data.moveRow(card.checklist, item.id, 1)}>↓</button>
              <button class="remove-item" @click=${() => data.removeItem(card, item)}>×</button>
            </li>`
          )}
        </ol>
        <form class="add-item" @submit=${submitText(text => data.addItem(card, text))}>
          <input name="text" placeholder="New step" aria-label="New step" autocomplete="off" />
        </form>
      </fieldset>
    </section>`;
  }
  render() {
    const card = openCard();
    return html`<dialog @close=${this.close}>
      ${card && this.fields(card, board())}
      <button class="undo-here" ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button class="close" @click=${this.close}>Close</button>
    </dialog>`;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (openCard() && !dialog.open) dialog.showModal();
    if (!openCard() && dialog.open) dialog.close();
  }
}
CardDialog.define("card-dialog");

define("plan-people", () => html`
  <h2>Team</h2>
  <ul>
    ${plan.members.map(
      member => html`<li key=${member.id} data-member=${member.id}>
        <input class="member-name" .value=${member.name} @input=${typed(member, "name")} />
        <button class="remove-member" @click=${() => data.removeMember(member)}>Remove</button>
      </li>`
    )}
  </ul>
  <form class="add-member" @submit=${submitText(data.addMember)}>
    <input name="text" placeholder="New member" aria-label="New member" autocomplete="off" />
  </form>
`);

define("plan-bar", () => html`
  <input name="search" type="search" placeholder="Search" .value=${view.search} @input=${typed(view, "search")} />
  <select name="by-assignee" .value=${view.assignee} @change=${typed(view, "assignee")}>
    <option value="">Everybody</option>
    ${plan.members.map(member => html`<option key=${member.id} value=${member.id}>${member.name}</option>`)}
    ${view.assignee && !nameOf(view.assignee) && html`<option value=${view.assignee}>somebody who left</option>`}
  </select>
  <select name="by-label" .value=${view.label} @change=${typed(view, "label")}>
    <option value="">All labels</option>
    ${LABELS.map(label => html`<option>${label}</option>`)}
  </select>
  <button class="undo" ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
  <button class="redo" ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
  <span class="steps">${mine.currentIndex} / ${mine.length}</span>
  <output class="online">${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</output>
  ${!device.open && html`<p>Not saved on this device</p>`}
`);

class PlanApp extends JodsElement {
  onconnect() {
    addEventListener(
      "keydown",
      event => {
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
        if (event.composedPath()[0].closest?.("input, textarea, select")) return; // the field has an undo of its own
        event.preventDefault();
        if (event.shiftKey) mine.redo();
        else mine.undo();
      },
      { signal: this.signal }
    );
  }
  render() {
    const now = board();
    return html`
      <nav>
        ${plan.boards.map(
          b => html`<button key=${b.id} data-board=${b.id} aria-current=${b === now} @click=${() => (view.boardId = b.id)}>${b.name}</button>`
        )}
        <form class="add-board" @submit=${submitText(data.addBoard)}>
          <input name="text" placeholder="New board" aria-label="New board" autocomplete="off" />
        </form>
      </nav>
      <plan-bar></plan-bar>
      ${now
        ? html`<main key=${now.id}>
            <h1><input class="board-name" aria-label="Board name" .value=${now.name} @input=${typed(now, "name")} /></h1>
            <button class="delete-board" @click=${() => data.removeBoard(now)}>Delete board</button>
            <div class="columns">
              ${now.columns.map(column => html`<plan-column key=${column.id} data-column=${column.id} .column=${column} .board=${now}></plan-column>`)}
            </div>
            <form class="add-column" @submit=${submitText(text => data.addColumn(now, text))}>
              <input name="text" placeholder="New column" aria-label="New column" autocomplete="off" />
            </form>
          </main>`
        : html`<p>No board yet.</p>`}
      <plan-people></plan-people>
      <card-dialog></card-dialog>
    `;
  }
}
PlanApp.define("plan-app");

if (location.protocol !== "file:") navigator.serviceWorker?.register("/sw.js");
Object.assign(globalThis, { app: { ...data, flush, json } }); // for the test
