import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
type Timer = { id: string; name: string; endsAt: number | null; left: number };
type Removed = { timer: Timer; at: number; until: number };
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

const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - Date.now());

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

type RowProps = {
  timer: Timer;
  onEdit: (values: Partial<Timer>) => void;
  onMove: (by: 1 | -1) => void;
  onRemove: () => void;
};

function Row({ timer, onEdit, onMove, onRemove }: RowProps) {
  const left = timeLeft(timer);

  function pauseOrResume() {
    if (timer.endsAt === null) onEdit({ endsAt: Date.now() + timer.left });
    else onEdit({ endsAt: null, left: timeLeft(timer) });
  }

  return (
    <li data-testid="timer">
      <input
        aria-label="Name"
        data-testid="name"
        value={timer.name}
        onChange={(event) => onEdit({ name: event.target.value })}
      />
      <span data-testid="time-left">{format(left)}</span>
      {left > 0 ? (
        <button data-testid="pause" onClick={pauseOrResume}>
          {timer.endsAt === null ? "Resume" : "Pause"}
        </button>
      ) : (
        <strong data-testid="done">Done</strong>
      )}
      <button data-testid="up" onClick={() => onMove(-1)}>Up</button>
      <button data-testid="down" onClick={() => onMove(1)}>Down</button>
      <button data-testid="remove" onClick={onRemove}>Remove</button>
    </li>
  );
}

function NewTimer({ onStart }: { onStart: (name: string, minutes: number) => void }) {
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !(Number(minutes) > 0)) return;
    onStart(name.trim(), Number(minutes));
    setName("");
    setMinutes("");
  }

  return (
    <form onSubmit={submit}>
      <input
        aria-label="Name"
        data-testid="new-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <input
        type="number"
        step="any"
        aria-label="Minutes"
        data-testid="new-minutes"
        value={minutes}
        onChange={(event) => setMinutes(event.target.value)}
      />
      <button data-testid="start">Start</button>
    </form>
  );
}

function App() {
  const [timers, setTimers] = useState(load);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTick((tick) => tick + 1);
      setRemoved((removed) => (removed && removed.until <= Date.now() ? null : removed));
    }, 200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(timers));
    } catch {
      // Storage is full or blocked: the page goes on without saving.
    }
  }, [timers]);

  function start(name: string, minutes: number) {
    const endsAt = Date.now() + minutes * 60_000;
    setTimers([...timers, { id: crypto.randomUUID(), name, endsAt, left: 0 }]);
  }

  function edit(id: string, values: Partial<Timer>) {
    setTimers(timers.map((timer) => (timer.id === id ? { ...timer, ...values } : timer)));
  }

  function move(from: number, by: 1 | -1) {
    const to = from + by;
    if (to < 0 || to >= timers.length) return;
    setTimers(timers.toSpliced(from, 1).toSpliced(to, 0, timers[from]));
  }

  function remove(at: number) {
    setRemoved({ timer: timers[at], at, until: Date.now() + 5000 });
    setTimers(timers.toSpliced(at, 1));
  }

  function undoRemove() {
    if (removed) setTimers(timers.toSpliced(removed.at, 0, removed.timer));
    setRemoved(null);
  }

  const next = timers
    .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt! - b.endsAt!)[0];

  return (
    <main>
      <h1>Kitchen timers</h1>
      <NewTimer onStart={start} />
      <p data-testid="next">
        {next ? `Next: ${next.name} in ${format(timeLeft(next))}` : "Nothing is running"}
      </p>
      {removed && (
        <button data-testid="undo-remove" onClick={undoRemove}>Undo: remove {removed.timer.name}</button>
      )}
      <ul>
        {timers.map((timer, at) => (
          <Row
            key={timer.id}
            timer={timer}
            onEdit={(values) => edit(timer.id, values)}
            onMove={(by) => move(at, by)}
            onRemove={() => remove(at)}
          />
        ))}
      </ul>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(<App />);
