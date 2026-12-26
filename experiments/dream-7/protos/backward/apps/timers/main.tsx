import { listOf, mount, move, redraw, remove, saved, state } from "back";

/** A running timer ends at `endsAt`. A paused one has the time in `left`. */
const kitchen = saved("kitchen-timers", {
  timers: listOf({ id: "", name: "", running: true, endsAt: 0, left: 0 }),
});
type Timer = (typeof kitchen.timers)[number];

const form = state({ name: "", minutes: null as number | null });
const trash = state({ timer: null as Timer | null, at: 0, until: 0 });

setInterval(redraw, 200);

const timeLeft = (timer: Timer) =>
  timer.running ? Math.max(0, timer.endsAt - Date.now()) : timer.left;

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
  const endsAt = Date.now() + form.minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, running: true, endsAt, left: 0 });
  Object.assign(form, { name: "", minutes: null });
}

function pauseOrResume(timer: Timer) {
  if (timer.running) timer.left = timeLeft(timer);
  else timer.endsAt = Date.now() + timer.left;
  timer.running = !timer.running;
}

function moveToTrash(timer: Timer) {
  const at = remove(kitchen.timers, timer);
  Object.assign(trash, { timer, at, until: Date.now() + 5000 });
}

function undoRemove() {
  if (trash.timer) kitchen.timers.splice(trash.at, 0, trash.timer);
  trash.timer = null;
}

const TimerRow = ({ timer }: { timer: Timer }) => (
  <li data-testid="timer">
    <input aria-label="Name" data-testid="name" bind={() => timer.name} />
    <span data-testid="time-left">{format(timeLeft(timer))}</span>
    {timeLeft(timer) > 0 ? (
      <button data-testid="pause" onClick={() => pauseOrResume(timer)}>
        {timer.running ? "Pause" : "Resume"}
      </button>
    ) : (
      <strong data-testid="done">Done</strong>
    )}
    <button data-testid="up" onClick={() => move(kitchen.timers, timer, -1)}>
      Up
    </button>
    <button data-testid="down" onClick={() => move(kitchen.timers, timer, 1)}>
      Down
    </button>
    <button data-testid="remove" onClick={() => moveToTrash(timer)}>
      Remove
    </button>
  </li>
);

mount("#app", () => {
  const first = next();
  return (
    <>
      <h1>Kitchen timers</h1>
      <form onSubmit={start}>
        <input aria-label="Name" data-testid="new-name" bind={() => form.name} />
        <input
          type="number"
          step="any"
          aria-label="Minutes"
          data-testid="new-minutes"
          bind={() => form.minutes}
        />
        <button data-testid="start">Start</button>
      </form>
      <p data-testid="next">
        {first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running"}
      </p>
      {trash.timer && Date.now() < trash.until && (
        <button data-testid="undo-remove" onClick={undoRemove}>
          Undo: remove {trash.timer.name}
        </button>
      )}
      <ul>
        {kitchen.timers.map((timer) => (
          <TimerRow key={timer.id} timer={timer} />
        ))}
      </ul>
    </>
  );
});
