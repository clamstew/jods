import { everySecond, listOf, page, saved, state } from "wish";

/** A running timer ends at `endsAt`. A paused one has the time in `left`. */
const kitchen = saved("kitchen-timers", {
  timers: listOf({ id: "", name: "", running: true, endsAt: 0, left: 0 }),
});
const form = state({ name: "", minutes: null });
const removed = state({ timer: null, at: 0, until: 0 });
everySecond(page.draw);

const timeLeft = (timer) => (timer.running ? Math.max(0, timer.endsAt - Date.now()) : timer.left);

const next = () =>
  kitchen.timers
    .filter((timer) => timer.running && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt - b.endsAt)[0];

function format(ms) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function start() {
  const name = form.name.trim();
  if (!name || !(form.minutes > 0)) return;
  const endsAt = Date.now() + form.minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, running: true, endsAt, left: 0 });
  Object.assign(form, { name: "", minutes: null });
}

function pauseOrResume(timer) {
  if (timer.running) timer.left = timeLeft(timer);
  else timer.endsAt = Date.now() + timer.left;
  timer.running = !timer.running;
}

function remove(timer) {
  const at = kitchen.timers.indexOf(timer);
  kitchen.timers.splice(at, 1);
  Object.assign(removed, { timer, at, until: Date.now() + 5000 });
}

function undoRemove() {
  kitchen.timers.splice(removed.at, 0, removed.timer);
  removed.until = 0;
}

const Timer = ({ timer }) => (
  <li data-testid="timer">
    <input aria-label="Name" data-testid="name" bind={timer.name} />
    <span data-testid="time-left">{format(timeLeft(timer))}</span>
    {timeLeft(timer) > 0 ? (
      <button data-testid="pause" onClick={() => pauseOrResume(timer)}>
        {timer.running ? "Pause" : "Resume"}
      </button>
    ) : (
      <strong data-testid="done">Done</strong>
    )}
    <button data-testid="up" onClick={() => kitchen.timers.move(timer, -1)}>Up</button>
    <button data-testid="down" onClick={() => kitchen.timers.move(timer, 1)}>Down</button>
    <button data-testid="remove" onClick={() => remove(timer)}>Remove</button>
  </li>
);

page(() => (
  <>
    <h1>Kitchen timers</h1>
    <form onSubmit={start}>
      <input aria-label="Name" data-testid="new-name" bind={form.name} />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        bind={form.minutes}
      />
      <button data-testid="start">Start</button>
    </form>
    <p data-testid="next">
      {next() ? `Next: ${next().name} in ${format(timeLeft(next()))}` : "Nothing is running"}
    </p>
    {removed.until > Date.now() && (
      <button data-testid="undo-remove" onClick={undoRemove}>
        Undo: remove {removed.timer.name}
      </button>
    )}
    <ul>
      {kitchen.timers.map((timer) => (
        <Timer timer={timer} />
      ))}
    </ul>
  </>
));
