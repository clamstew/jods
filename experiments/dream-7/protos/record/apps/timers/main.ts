import { draw, html, save, state } from "record";

/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
type Timer = { name: string; endsAt: number | null; left: number };

const kitchen = state({ timers: [] as Timer[] });
save(kitchen, "kitchen-timers");
const page = state({ name: "", minutes: "", now: Date.now() });
const trash = state({ timer: null as Timer | null, at: 0, until: 0 });

setInterval(() => {
  page.now = Date.now();
  if (trash.timer && trash.until <= page.now) trash.timer = null;
}, 200);

const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - Date.now());

const next = () =>
  kitchen.timers
    .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt! - b.endsAt!)[0];

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start() {
  const name = page.name.trim();
  const minutes = Number(page.minutes);
  if (!name || !(minutes > 0)) return;
  kitchen.timers.push({ name, endsAt: Date.now() + minutes * 60_000, left: 0 });
  page.name = "";
  page.minutes = "";
}

function pauseOrResume(timer: Timer) {
  if (timer.endsAt === null) timer.endsAt = Date.now() + timer.left;
  else {
    timer.left = timeLeft(timer);
    timer.endsAt = null;
  }
}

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
  Object.assign(trash, { timer, at, until: Date.now() + 5000 });
}

function undoRemove() {
  if (trash.timer) kitchen.timers.splice(trash.at, 0, trash.timer);
  trash.timer = null;
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

const row = (timer: Timer) => {
  const left = timeLeft(timer);
  return html`
    <li key=${timer} data-testid="timer">
      <input
        aria-label="Name"
        data-testid="name"
        .value=${timer.name}
        @input=${(event: Event) => (timer.name = value(event))}
      />
      <span data-testid="time-left">${format(left)}</span>
      ${left > 0
        ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>
            ${timer.endsAt === null ? "Resume" : "Pause"}
          </button>`
        : html`<strong data-testid="done">Done</strong>`}
      <button data-testid="up" @click=${() => move(timer, -1)}>Up</button>
      <button data-testid="down" @click=${() => move(timer, 1)}>Down</button>
      <button data-testid="remove" @click=${() => remove(timer)}>Remove</button>
    </li>
  `;
};

draw(() => {
  const first = next();
  return html`
    <h1>Kitchen timers</h1>
    <form @submit=${start}>
      <input
        aria-label="Name"
        data-testid="new-name"
        .value=${page.name}
        @input=${(event: Event) => (page.name = value(event))}
      />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        .value=${page.minutes}
        @input=${(event: Event) => (page.minutes = value(event))}
      />
      <button data-testid="start">Start</button>
    </form>
    <p data-testid="next">
      ${first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
    </p>
    ${trash.timer &&
    html`<button data-testid="undo-remove" @click=${undoRemove}>
      Undo: remove ${trash.timer.name}
    </button>`}
    <ul>
      ${kitchen.timers.map(row)}
    </ul>
  `;
});
