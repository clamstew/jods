import { computed, define, html, listOf, persist, store } from "jods";

// A running timer has `endsAt`, a paused one has the time in `left`.
const kitchen = store({ timers: listOf({ name: "", endsAt: null as number | null, left: 0 }) });
type Timer = (typeof kitchen.timers)[number];
persist(kitchen, "kitchen-timers");

const page = store({
  now: Date.now(),
  name: "",
  minutes: "",
  removed: null as Timer | null,
  at: 0,
  until: 0,
  next: computed((): Timer | undefined =>
    kitchen.timers.filter((timer) => timer.endsAt && left(timer) > 0).sort((a, b) => a.endsAt! - b.endsAt!)[0]
  ),
});
setInterval(() => (page.now = Date.now()), 200);

const left = (timer: Timer): number => (timer.endsAt ? Math.max(0, timer.endsAt - page.now) : timer.left);

function time(timer: Timer) {
  const seconds = Math.ceil(left(timer) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start() {
  const name = page.name.trim(), minutes = Number(page.minutes);
  if (!name || !(minutes > 0)) return;
  page.now = Date.now();
  kitchen.timers.push({ name, endsAt: page.now + minutes * 60_000 });
  page.name = page.minutes = "";
}

function pauseOrResume(timer: Timer) {
  page.now = Date.now();
  if (timer.endsAt) Object.assign(timer, { left: left(timer), endsAt: null });
  else timer.endsAt = page.now + timer.left;
}

function move(timer: Timer, by: number) {
  const from = kitchen.timers.indexOf(timer), to = from + by;
  if (to < 0 || to >= kitchen.timers.length) return;
  kitchen.timers.splice(from, 1);
  kitchen.timers.splice(to, 0, timer);
}

function remove(timer: Timer) {
  const at = kitchen.timers.indexOf(timer);
  Object.assign(page, { removed: kitchen.timers.splice(at, 1)[0], at, until: Date.now() + 5000 });
}

function undo() {
  kitchen.timers.splice(page.at, 0, page.removed!);
  page.removed = null;
}

const row = (timer: Timer) => html`
  <li key=${timer.id} data-testid="timer">
    <input aria-label="Name" data-testid="name" .value=${timer.name} @input=${(event) => (timer.name = event.target.value)} />
    <span data-testid="time-left">${time(timer)}</span>
    ${left(timer) > 0
      ? html`<button data-testid="pause" @click=${() => pauseOrResume(timer)}>${timer.endsAt ? "Pause" : "Resume"}</button>`
      : html`<strong data-testid="done">Done</strong>`}
    <button data-testid="up" @click=${() => move(timer, -1)}>Up</button>
    <button data-testid="down" @click=${() => move(timer, 1)}>Down</button>
    <button data-testid="remove" @click=${() => remove(timer)}>Remove</button>
  </li>`;

define("kitchen-timers", () => html`
  <h1>Kitchen timers</h1>
  <form @submit=${start}>
    <input aria-label="Name" data-testid="new-name" .value=${page.name} @input=${(event) => (page.name = event.target.value)} />
    <input type="number" step="any" aria-label="Minutes" data-testid="new-minutes" .value=${page.minutes} @input=${(event) => (page.minutes = event.target.value)} />
    <button data-testid="start">Start</button>
  </form>
  <p data-testid="next">${page.next ? `Next: ${page.next.name} in ${time(page.next)}` : "Nothing is running"}</p>
  ${page.removed && page.until > page.now && html`<button data-testid="undo-remove" @click=${undo}>Undo</button>`}
  <ul>${kitchen.timers.map(row)}</ul>
`);

document.querySelector("#app")!.append(document.createElement("kitchen-timers"));
