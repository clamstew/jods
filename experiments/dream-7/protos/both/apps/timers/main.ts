import { bind, html, listOf, mount, saved, store } from "jods/web";

/** A running timer ends at `endsAt`. A paused one has the time in `left`. */
const kitchen = saved("kitchen-timers", {
  timers: listOf({ id: "", name: "", running: true, endsAt: 0, left: 0 }),
});
type Timer = (typeof kitchen.timers)[number];

const clock = store({ now: Date.now() });
const form = store({ name: "", minutes: null as number | null });
const trash = store({ timer: null as Timer | null, at: 0, until: 0 });

const tick = () => (clock.now = Date.now());
setInterval(tick, 200);

const timeLeft = (timer: Timer) =>
  timer.running ? Math.max(0, timer.endsAt - clock.now) : timer.left;

const next = () =>
  kitchen.timers
    .filter((timer) => timer.running && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt - b.endsAt)[0];

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start() {
  const name = form.name.trim();
  if (!name || !form.minutes || form.minutes < 0) return;
  const endsAt = tick() + form.minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, running: true, endsAt, left: 0 });
  Object.assign(form, { name: "", minutes: null });
}

function pauseOrResume(timer: Timer) {
  tick();
  if (timer.running) timer.left = timeLeft(timer);
  else timer.endsAt = clock.now + timer.left;
  timer.running = !timer.running;
}

function move(timer: Timer, by: 1 | -1) {
  const from = kitchen.timers.indexOf(timer);
  const to = from + by;
  if (to < 0 || to >= kitchen.timers.length) return;
  kitchen.timers.splice(to, 0, ...kitchen.timers.splice(from, 1));
}

function remove(timer: Timer) {
  const at = kitchen.timers.indexOf(timer);
  kitchen.timers.splice(at, 1);
  Object.assign(trash, { timer, at, until: tick() + 5000 });
}

function undoRemove() {
  if (trash.timer) kitchen.timers.splice(trash.at, 0, trash.timer);
  trash.timer = null;
}

const row = (timer: Timer) => html`
  <li key=${timer.id} data-testid="timer">
    <input aria-label="Name" data-testid="name" value=${bind(timer, "name")} />
    <span data-testid="time-left">${format(timeLeft(timer))}</span>
    ${timeLeft(timer) > 0
      ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>
          ${timer.running ? "Pause" : "Resume"}
        </button>`
      : html`<strong data-testid="done">Done</strong>`}
    <button data-testid="up" @click=${() => move(timer, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(timer, 1)}>Down</button>
    <button data-testid="remove" @click=${() => remove(timer)}>Remove</button>
  </li>
`;

mount("#app", () => {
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
    ${trash.timer &&
    clock.now < trash.until &&
    html`<button data-testid="undo-remove" @click=${undoRemove}>
      Undo: remove ${trash.timer.name}
    </button>`}
    <ul>
      ${kitchen.timers.map(row)}
    </ul>
  `;
});
