import { html, nothing, render } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

/** `held` is set by "Pause all", so that "Resume all" finds the same timers. */
/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
type Timer = { id: string; name: string; endsAt: number | null; left: number; held?: boolean };
const KEY = "kitchen-timers";

function load(): Timer[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (timer) =>
        typeof timer?.id === "string" &&
        typeof timer.name === "string" &&
        typeof timer.left === "number" &&
        (timer.endsAt === null || typeof timer.endsAt === "number")
    );
  } catch {
    return [];
  }
}

const state = {
  timers: load(),
  removed: null as { timer: Timer; at: number; until: number } | null,
  name: "",
  minutes: "",
};

/** Saves, and draws the page. Every change of a timer ends here. */
function changed() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state.timers));
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }
  update();
}

const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - Date.now());

const next = () =>
  state.timers
    .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt! - b.endsAt!)[0];

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start(event: SubmitEvent) {
  event.preventDefault();
  const name = state.name.trim();
  const minutes = Number(state.minutes);
  if (!name || !(minutes > 0)) return;
  state.timers.push({ id: crypto.randomUUID(), name, endsAt: Date.now() + minutes * 60_000, left: 0 });
  state.name = "";
  state.minutes = "";
  changed();
}

function pauseOrResume(timer: Timer) {
  if (timer.endsAt === null) {
    timer.endsAt = Date.now() + timer.left;
    timer.held = false;
  } else {
    timer.left = timeLeft(timer);
    timer.endsAt = null;
  }
  changed();
}

function plus(timer: Timer) {
  if (timer.endsAt === null) timer.left += 60_000;
  else timer.endsAt = Math.max(timer.endsAt, Date.now()) + 60_000;
  changed();
}

const held = () => state.timers.some((timer) => timer.held);

function pauseOrResumeAll() {
  const pausing = Boolean(next());
  for (const timer of state.timers) {
    if (pausing) {
      const running = timer.endsAt !== null && timeLeft(timer) > 0;
      if (running) pauseOrResume(timer);
      timer.held = running;
    } else if (timer.held) pauseOrResume(timer);
  }
  changed();
}

function sort() {
  state.timers.sort((a, b) => timeLeft(a) - timeLeft(b));
  changed();
}

function move(timer: Timer, by: 1 | -1) {
  const from = state.timers.indexOf(timer);
  const to = from + by;
  if (to < 0 || to >= state.timers.length) return;
  state.timers.splice(from, 1);
  state.timers.splice(to, 0, timer);
  changed();
}

function remove(timer: Timer) {
  const at = state.timers.indexOf(timer);
  state.timers.splice(at, 1);
  state.removed = { timer, at, until: Date.now() + 5000 };
  changed();
}

function undoRemove() {
  if (state.removed) state.timers.splice(state.removed.at, 0, state.removed.timer);
  state.removed = null;
  changed();
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

const row = (timer: Timer) => {
  const left = timeLeft(timer);
  return html`
    <li data-testid="timer">
      <input
        aria-label="Name"
        data-testid="name"
        .value=${live(timer.name)}
        @input=${(event: Event) => {
          timer.name = value(event);
          changed();
        }}
      />
      <span data-testid="time-left">${format(left)}</span>
      ${left > 0
        ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>
            ${timer.endsAt === null ? "Resume" : "Pause"}
          </button>`
        : html`<strong data-testid="done">Done</strong>`}
      <button data-testid="plus" @click=${() => plus(timer)}>+1 minute</button>
      <button data-testid="up" @click=${() => move(timer, -1)}>Up</button>
      <button data-testid="down" @click=${() => move(timer, 1)}>Down</button>
      <button data-testid="remove" @click=${() => remove(timer)}>Remove</button>
    </li>
  `;
};

const app = () => {
  const first = next();
  return html`
    <h1>Kitchen timers</h1>
    <form @submit=${start}>
      <input
        aria-label="Name"
        data-testid="new-name"
        .value=${live(state.name)}
        @input=${(event: Event) => (state.name = value(event))}
      />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        .value=${live(state.minutes)}
        @input=${(event: Event) => (state.minutes = value(event))}
      />
      <button data-testid="start">Start</button>
    </form>
    <p data-testid="next">
      ${first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
    </p>
    <button data-testid="pause-all" ?disabled=${!first && !held()} @click=${pauseOrResumeAll}>
      ${!first && held() ? "Resume all" : "Pause all"}
    </button>
    <button data-testid="sort" @click=${sort}>Sort</button>
    ${state.removed
      ? html`<button data-testid="undo-remove" @click=${undoRemove}>
          Undo: remove ${state.removed.timer.name}
        </button>`
      : nothing}
    <ul>
      ${repeat(state.timers, (timer) => timer.id, row)}
    </ul>
  `;
};

function update() {
  render(app(), document.querySelector<HTMLElement>("#app")!);
}

setInterval(() => {
  if (state.removed && state.removed.until <= Date.now()) state.removed = null;
  update();
}, 200);
update();
