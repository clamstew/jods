import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { draft } from "jods/draft";
import { assistant, first } from "./assistant.js";

const board = (window.board = store({ tasks: first() }));
const plan = draft(board);
const text = (value) => (value === undefined ? "nothing" : value.text ?? String(value));

class TaskBoard extends JodsElement {
  render() {
    return html`
      <ul id="tasks">
        ${board.tasks.map(
          (task) => html`<li key=${task.id}>
            <input type="checkbox" .checked=${task.done} @change=${() => (task.done = !task.done)} />
            <input .value=${task.text} @input=${(event) => (task.text = event.target.value)} />
          </li>`
        )}
      </ul>
      <button id="ask" @click=${() => assistant(plan.store)}>Ask the assistant</button>
      <ul id="plan">
        ${plan.changes.map(
          (change) => html`<li key=${change.path.join()}>
            ${change.kind} ${change.path.slice(1).join(" ")}: ${text(change.was)} → ${text(change.is)}
            <button @click=${() => plan.accept(change)}>Accept</button>
            <button @click=${() => plan.reject(change)}>Reject</button>
          </li>`
        )}
      </ul>
      <button id="all" ?disabled=${!plan.changes.length} @click=${() => plan.accept()}>Accept all</button>
    `;
  }
}
TaskBoard.define("task-board");
