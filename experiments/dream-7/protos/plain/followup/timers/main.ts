import { bind, html, keep, show } from "plain";

/**
 * A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`.
 * `byAll`: paused with "Pause all", so "Resume all" starts it again.
 */
const example = { id: "", name: "", endsAt: null as number | null, left: 0, byAll: false };
type Timer = typeof example;

const kitchen = { timers: [] as Timer[] };
keep(kitchen, "kitchen-timers", { like: { timers: [example] } });
const form = { name: "", minutes: "" };
let removed: { timer: Timer; at: number; until: number } | null = null;

const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - Date.now());

const running = () =>
  kitchen.timers.filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0);
const next = () => running().sort((a, b) => a.endsAt! - b.endsAt!)[0];
const waiting = () => kitchen.timers.filter((timer) => timer.byAll);

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start() {
  const name = form.name.trim();
  const minutes = Number(form.minutes);
  if (!name || !(minutes > 0)) return;
  const endsAt = Date.now() + minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, endsAt, left: 0, byAll: false });
  form.name = "";
  form.minutes = "";
}

function pauseOrResume(timer: Timer) {
  timer.byAll = false;
  if (timer.endsAt === null) timer.endsAt = Date.now() + timer.left;
  else {
    timer.left = timeLeft(timer);
    timer.endsAt = null;
  }
}

function pauseOrResumeAll() {
  const some = running();
  for (const timer of some.length ? some : waiting()) pauseOrResume(timer);
  for (const timer of kitchen.timers) timer.byAll = some.includes(timer);
}

function addMinute(timer: Timer) {
  if (timeLeft(timer) === 0) timer.endsAt = Date.now() + 60_000;
  else if (timer.endsAt === null) timer.left += 60_000;
  else timer.endsAt += 60_000;
}

const sort = () => kitchen.timers.sort((a, b) => timeLeft(a) - timeLeft(b));

function move(timer: Timer, by: 1 | -1) {
  const from = kitchen.timers.indexOf(timer);
  const to = from + by;
  if (to < 0 || to >= kitchen.timers.length) return;
  kitchen.timers.splice(from, 1);
  kitchen.timers.splice(to, 0, timer);
}

function remove(timer: Timer) {
  const at = kitchen.timers.indexOf(timer);
  kitchen.timers.splice(at, 1);
  removed = { timer, at, until: Date.now() + 5000 };
}

function undoRemove() {
  if (removed) kitchen.timers.splice(removed.at, 0, removed.timer);
  removed = null;
}

const row = (timer: Timer) => html`
  <li key=${timer.id} data-testid="timer">
    <input aria-label="Name" data-testid="name" value=${bind(timer, "name")} />
    <span data-testid="time-left">${format(timeLeft(timer))}</span>
    ${timeLeft(timer) > 0
      ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>
          ${timer.endsAt === null ? "Resume" : "Pause"}
        </button>`
      : html`<strong data-testid="done">Done</strong>`}
    <button data-testid="plus" @click=${() => addMinute(timer)}>+1 minute</button>
    <button data-testid="up" @click=${() => move(timer, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(timer, 1)}>Down</button>
    <button data-testid="remove" @click=${() => remove(timer)}>Remove</button>
  </li>
`;

show("#app", () => {
  const first = next();
  return html`
    <h1>Kitchen timers</h1>
    <form @submit=${start}>
      <input aria-label="Name" data-testid="new-name" value=${bind(form, "name")} />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        value=${bind(form, "minutes")}
      />
      <button data-testid="start">Start</button>
    </form>
    <p data-testid="next">
      ${first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
    </p>
    <button
      data-testid="pause-all"
      disabled=${!first && !waiting().length}
      @click=${pauseOrResumeAll}
    >
      ${!first && waiting().length ? "Resume all" : "Pause all"}
    </button>
    <button data-testid="sort" @click=${sort}>Sort by time left</button>
    ${removed &&
    removed.until > Date.now() &&
    html`<button data-testid="undo-remove" @click=${undoRemove}>
      Undo: remove ${removed.timer.name}
    </button>`}
    <ul>
      ${kitchen.timers.map(row)}
    </ul>
  `;
});
