import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { saved, sync } from "jods/live";

const board = store({ tasks: [] });
const mine = history(board);
sync(saved("board"), board);
const server = sync("/board", board);

class TeamBoard extends JodsElement {
  add(e) {
    e.preventDefault();
    board.tasks.push({ id: crypto.randomUUID(), text: e.target.text.value, done: false });
    e.target.reset();
  }
  render() {
    return html`
      <form @submit=${this.add}><input name="text" placeholder="What is to do?" autocomplete="off" required /></form>
      <ul>
        ${board.tasks.map((task) => html`
          <li key=${task.id}>
            <input type="checkbox" .checked=${task.done} @change=${(e) => (task.done = e.target.checked)} />
            <input .value=${task.text} @input=${(e) => (task.text = e.target.value)} />
            <button @click=${() => board.tasks.splice(board.tasks.indexOf(task), 1)}>Delete</button>
          </li>`)}
      </ul>
      <button ?disabled=${!mine.canUndo} @click=${() => mine.undo()}>Undo</button>
      <button ?disabled=${!mine.canRedo} @click=${() => mine.redo()}>Redo</button>
      <p>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</p>`;
  }
}
TeamBoard.define("team-board");
