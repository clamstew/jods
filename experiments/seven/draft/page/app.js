import { define, draft, history, html, json, persist, store } from "./jods.js";
import { claude, first, wishes } from "./claude.js";

const board = store({ tasks: first() }), ask = store({ wish: "", busy: false, note: "", seen: false });
persist(board, "new-years-eve"); // on this device
persist(ask, "new-years-eve-ask");
const mine = history(board), plan = draft(board);
try {
  persist(plan.store, "new-years-eve-draft", sessionStorage); // what waits is still there after a reload
} catch {} // a page without storage

async function go(wish) {
  Object.assign(ask, { wish, busy: true, note: "Claude is thinking. Go on with the plan if you like: what you change stays." });
  try {
    const asked = json(plan.store);
    const { answer, note } = await claude(wish, asked);
    plan.propose(answer, asked);
    ask.note = plan.changes.length ? note : "Claude would leave it as it is.";
  } catch (error) {
    ask.note = `That did not work: ${error.message}`;
  }
  ask.busy = false;
}

async function startOver() {
  board.tasks = first();
  plan.reject();
  await go(wishes[0]);
}

const accept = (changes) => changes.forEach((change) => plan.accept(change));
const reject = (changes) => changes.forEach((change) => plan.reject(change));
const yesOrNo = (changes) => html`<div class="act">
  <button class="yes" @click=${() => accept(changes)}>Yes</button>
  <button class="no" @click=${() => reject(changes)}>No</button>
</div>`;

/** The rows as Claude would have them, and in between what it would take out */
function rows() {
  const all = [...plan.store.tasks];
  board.tasks.forEach((task, i) => {
    if (!all.some(({ id }) => id === task.id)) all.splice(all.findIndex(({ id }) => id === board.tasks[i - 1]?.id) + 1, 0, task);
  });
  return all;
}

const names = { when: "Time", text: "What", who: "Who" };

function line(row, changes) {
  const task = board.tasks.find(({ id }) => id === row.id);
  const gone = changes.some(({ kind }) => kind === "remove");
  const changed = (key) => changes.some(({ path }) => path[2] === key);
  // What Claude wrote stands under what is there, or alone if the row is new
  const pencil = (key, text) => html`<ins class=${task ? `${key} new` : key}>${text}</ins>`;
  return html`<li key=${row.id} class=${task?.done ? "is-done" : ""}>
    ${task && html`<input class="done" type="checkbox" aria-label="Done" .checked=${task.done} ?disabled=${gone} @change=${() => (task.done = !task.done)} />`}
    ${(!task || changed("done")) && pencil("done", task ? (row.done ? "✓" : "–") : "+")}
    ${Object.keys(names).map((key) => html`
      ${task && html`<input class=${gone || changed(key) ? `${key} old` : key} aria-label=${names[key]} .value=${task[key]} ?disabled=${gone} @input=${(event) => (task[key] = event.target.value)} />`}
      ${(!task || changed(key)) && pencil(key, row[key])}
    `)}
    ${changes.length
      ? yesOrNo(changes)
      : html`<div class="act"><button class="away" aria-label=${`Remove: ${task.text}`} @click=${() => board.tasks.splice(board.tasks.indexOf(task), 1)}>×</button></div>`}
  </li>`;
}

define("evening-plan", () => {
  const { changes } = plan, moved = changes.filter(({ kind }) => kind === "order");
  const waiting = new Set(changes.map(({ path }) => path[1])).size;
  return html`
    <div class="bar">
      <p role="status">${waiting ? `${waiting} ${waiting > 1 ? "proposals wait" : "proposal waits"} for you` : "Nothing waits for you"}</p>
      ${waiting > 1 && html`<button class="yes" @click=${() => plan.accept()}>All yes</button><button class="no" @click=${() => plan.reject()}>All no</button>`}
      <button ?disabled=${!mine.canUndo} aria-label="Undo" title="Undo" @click=${() => mine.undo()}>↶</button>
      <button ?disabled=${!mine.canRedo} aria-label="Redo" title="Redo" @click=${() => mine.redo()}>↷</button>
    </div>
    ${moved.length > 0 && html`<div class="moved"><ins class="text">In this order</ins>${yesOrNo(moved)}</div>`}
    <ul>${rows().map((row) => line(row, changes.filter(({ path }) => path[1] === row.id)))}</ul>
    <div class="bar">
      <button @click=${() => board.tasks.push({ id: Math.random().toString(36).slice(2), when: "", text: "", who: "", done: false })}>Add a line</button>
      <button ?disabled=${ask.busy} @click=${startOver}>Start over</button>
    </div>
  `;
});

define("ask-claude", () => html`
  <form @submit=${(event) => (event.preventDefault(), go(ask.wish))}>
    <label for="wish">What should Claude change?</label>
    <input id="wish" autocomplete="off" placeholder="The cat is afraid of fireworks" .value=${ask.wish} ?disabled=${ask.busy} @input=${(event) => (ask.wish = event.target.value)} />
    <button ?disabled=${ask.busy || !ask.wish.trim()}>${ask.busy ? "Thinking …" : "Ask Claude"}</button>
  </form>
  <p class="wishes scroll">${wishes.map((wish) => html`<button ?disabled=${ask.busy} @click=${() => go(wish)}>${wish}</button>`)}</p>
  <p class="note" role="status">${ask.note}</p>
`);

const spaced = (data) => JSON.stringify(data, null, 1).replace(/\n */g, " ");
define("plan-changes", () => html`<pre>${plan.changes.map(spaced).join("\n\n") || "[]"}</pre>`);

ask.busy = false; // it was thinking when the page was closed
if (!ask.seen) go(wishes[0]);
ask.seen = true;
