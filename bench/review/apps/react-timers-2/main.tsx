import { FormEvent, StrictMode, useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";

const KEY = "kitchen-timers";
const UNDO_MS = 5000;

// A timer is running while endAt is a number; then the time left is endAt - now.
// While paused (endAt === null), `left` holds the time left in ms.
type Timer = { id: string; name: string; left: number; endAt: number | null };
type Removed = { timer: Timer; index: number; token: number };
type State = { timers: Timer[]; removed: Removed | null; token: number };

type Action =
  | { type: "start"; name: string; ms: number; now: number }
  | { type: "rename"; id: string; name: string }
  | { type: "pause"; id: string; now: number }
  | { type: "resume"; id: string; now: number }
  | { type: "move"; id: string; by: -1 | 1 }
  | { type: "remove"; id: string }
  | { type: "undo" }
  | { type: "expire"; token: number };

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "start":
      return {
        ...state,
        timers: [
          ...state.timers,
          { id: newId(), name: action.name, left: action.ms, endAt: action.now + action.ms },
        ],
      };

    case "rename":
      return {
        ...state,
        timers: state.timers.map((t) => (t.id === action.id ? { ...t, name: action.name } : t)),
      };

    case "pause":
      return {
        ...state,
        timers: state.timers.map((t) => {
          if (t.id !== action.id || t.endAt === null) return t;
          const left = t.endAt - action.now;
          if (left <= 0) return t; // already done, nothing to pause
          return { ...t, left, endAt: null };
        }),
      };

    case "resume":
      return {
        ...state,
        timers: state.timers.map((t) => {
          if (t.id !== action.id || t.endAt !== null || t.left <= 0) return t;
          return { ...t, endAt: action.now + t.left };
        }),
      };

    case "move": {
      const i = state.timers.findIndex((t) => t.id === action.id);
      const j = i + action.by;
      if (i < 0 || j < 0 || j >= state.timers.length) return state;
      const timers = [...state.timers];
      [timers[i], timers[j]] = [timers[j], timers[i]];
      return { ...state, timers };
    }

    case "remove": {
      const index = state.timers.findIndex((t) => t.id === action.id);
      if (index < 0) return state;
      const token = state.token + 1;
      return {
        timers: state.timers.filter((t) => t.id !== action.id),
        removed: { timer: state.timers[index], index, token },
        token,
      };
    }

    case "undo": {
      if (!state.removed) return state;
      const { timer, index } = state.removed;
      const timers = [...state.timers];
      timers.splice(Math.min(index, timers.length), 0, timer);
      return { ...state, timers, removed: null };
    }

    case "expire":
      return state.removed?.token === action.token ? { ...state, removed: null } : state;
  }
}

function isTimer(value: unknown): value is Timer {
  if (typeof value !== "object" || value === null) return false;
  const t = value as Record<string, unknown>;
  return (
    typeof t.id === "string" &&
    typeof t.name === "string" &&
    typeof t.left === "number" &&
    Number.isFinite(t.left) &&
    t.left >= 0 &&
    (t.endAt === null || (typeof t.endAt === "number" && Number.isFinite(t.endAt)))
  );
}

function loadTimers(): Timer[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const timers: Timer[] = [];
    for (const item of parsed) {
      if (isTimer(item) && !seen.has(item.id)) {
        seen.add(item.id);
        timers.push(item);
      }
    }
    return timers;
  } catch {
    return []; // damaged or not readable: start without it
  }
}

function init(): State {
  return { timers: loadTimers(), removed: null, token: 0 };
}

function formatTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function TimerRow({
  timer,
  now,
  first,
  last,
  dispatch,
}: {
  timer: Timer;
  now: number;
  first: boolean;
  last: boolean;
  dispatch: (action: Action) => void;
}) {
  const running = timer.endAt !== null;
  const remaining = timer.endAt === null ? timer.left : timer.endAt - now;
  const done = remaining <= 0;

  return (
    <li data-testid="timer">
      <input
        data-testid="name"
        aria-label="Timer name"
        value={timer.name}
        onChange={(event) => dispatch({ type: "rename", id: timer.id, name: event.target.value })}
      />
      <span data-testid="time-left">{formatTime(remaining)}</span>
      {done ? (
        <span data-testid="done">Done</span>
      ) : (
        <button
          type="button"
          data-testid="pause"
          onClick={() =>
            dispatch(
              running
                ? { type: "pause", id: timer.id, now: Date.now() }
                : { type: "resume", id: timer.id, now: Date.now() },
            )
          }
        >
          {running ? "Pause" : "Resume"}
        </button>
      )}
      <button
        type="button"
        data-testid="up"
        disabled={first}
        onClick={() => dispatch({ type: "move", id: timer.id, by: -1 })}
      >
        Up
      </button>
      <button
        type="button"
        data-testid="down"
        disabled={last}
        onClick={() => dispatch({ type: "move", id: timer.id, by: 1 })}
      >
        Down
      </button>
      <button
        type="button"
        data-testid="remove"
        onClick={() => dispatch({ type: "remove", id: timer.id })}
      >
        Remove
      </button>
    </li>
  );
}

function App() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const [now, setNow] = useState(() => Date.now());
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");

  // Redraw often so the shown time is the real time left.
  useEffect(() => {
    const ticker = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(ticker);
  }, []);

  // Save the timers. A full storage is ignored: the page keeps working without saving.
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state.timers));
    } catch {
      // storage full or not available
    }
  }, [state.timers]);

  // The undo offer lasts 5 seconds.
  useEffect(() => {
    if (!state.removed) return;
    const token = state.removed.token;
    const timeout = setTimeout(() => dispatch({ type: "expire", token }), UNDO_MS);
    return () => clearTimeout(timeout);
  }, [state.removed]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    const mins = Number(minutes);
    const ms = mins * 60000;
    if (trimmed === "" || !(mins > 0) || !Number.isFinite(ms)) return;
    dispatch({ type: "start", name: trimmed, ms, now: Date.now() });
    setName("");
    setMinutes("");
  }

  let nextTimer: Timer | null = null;
  let nextEnd = Infinity;
  for (const t of state.timers) {
    if (t.endAt !== null && t.endAt - now > 0 && t.endAt < nextEnd) {
      nextTimer = t;
      nextEnd = t.endAt;
    }
  }

  return (
    <main>
      <h1>Kitchen timers</h1>

      <form onSubmit={submit}>
        <label>
          Name{" "}
          <input
            data-testid="new-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>{" "}
        <label>
          Minutes{" "}
          <input
            data-testid="new-minutes"
            type="number"
            step="any"
            min="0"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>{" "}
        <button type="submit" data-testid="start">
          Start
        </button>
      </form>

      <p data-testid="next">
        {nextTimer
          ? `Next: ${nextTimer.name} in ${formatTime(nextEnd - now)}`
          : "Nothing is running"}
      </p>

      <ol>
        {state.timers.map((timer, i) => (
          <TimerRow
            key={timer.id}
            timer={timer}
            now={now}
            first={i === 0}
            last={i === state.timers.length - 1}
            dispatch={dispatch}
          />
        ))}
      </ol>

      {state.removed && (
        <button type="button" data-testid="undo-remove" onClick={() => dispatch({ type: "undo" })}>
          Undo remove
        </button>
      )}
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
