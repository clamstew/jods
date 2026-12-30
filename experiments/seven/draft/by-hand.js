import { json, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { assistant, first } from "./assistant.js";

const board = (window.board = store({ tasks: first() }));
const plan = store({ changes: [] });
const text = (value) => (value === undefined ? "nothing" : value.text ?? String(value));

function ask() {
  const copy = structuredClone(json(board));
  assistant(copy);
  plan.changes = diff(json(board).tasks, copy.tasks);
}
function diff(was, is) {
  const out = [], old = new Map(was.map((task) => [task.id, task])), ids = new Set(is.map((task) => task.id));
  is.forEach((task, i) => {
    const before = old.get(task.id);
    if (!before) out.push({ kind: "add", id: task.id, is: task, after: is[i - 1]?.id });
    else
      for (const field of Object.keys(task))
        if (before[field] !== task[field]) out.push({ kind: "set", id: task.id, field, was: before[field], is: task[field] });
  });
  for (const task of was) if (!ids.has(task.id)) out.push({ kind: "remove", id: task.id, was: task });
  return out;
}
const find = (id) => board.tasks.findIndex((task) => task.id === id);
function accept(change) {
  const i = find(change.id);
  if (change.kind === "add") {
    if (i < 0) board.tasks.splice(find(change.after) + 1, 0, change.is);
  } else if (i >= 0) {
    if (change.kind === "remove") board.tasks.splice(i, 1);
    else board.tasks[i][change.field] = change.is;
  }
  reject(change);
}
function reject(change) {
  plan.changes.splice(plan.changes.indexOf(change), 1);
}
function acceptAll() {
  for (const change of [...plan.changes]) accept(change);
}
// What the board has now, not what it had when the assistant looked. A change to a row that is gone meanwhile is none.
function current(change) {
  const task = board.tasks[find(change.id)];
  return change.kind === "set" ? task?.[change.field] : task;
}
const open = () => plan.changes.filter((change) => change.kind === "add" || current(change) !== undefined);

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
      <button id="ask" @click=${ask}>Ask the assistant</button>
      <ul id="plan">
        ${open().map(
          (change) => html`<li key=${change.id + change.field}>
            ${change.kind} ${change.id} ${change.field}: ${text(current(change))} → ${text(change.is)}
            <button @click=${() => accept(change)}>Accept</button>
            <button @click=${() => reject(change)}>Reject</button>
          </li>`
        )}
      </ul>
      <button id="all" ?disabled=${!open().length} @click=${acceptAll}>Accept all</button>
    `;
  }
}
TaskBoard.define("task-board");
