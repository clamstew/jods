import { StrictMode, useEffect, useReducer, useState } from "react";
import type { Dispatch, FormEvent } from "react";
import { createRoot } from "react-dom/client";

const STORAGE_KEY = "kitchen-timers";
const UNDO_MS = 5000;
const MAX_TIME = 8.64e15; // the largest time a JavaScript Date can hold

// A running timer ends at `endAt` (ms since epoch). A paused timer keeps `left` (ms).
// A timer is "done" when it is running and `endAt` has passed; this is derived from the clock.
type Timer =
  | { id: string; name: string; status: "running"; endAt: number }
  | { id: string; name: string; status: "paused"; left: number };

type Undo = { timer: Timer; index: number; until: number };

type State = { timers: Timer[]; undo: Undo | null };

type Action =
  | { type: "add"; timer: Timer }
  | { type: "rename"; id: string; name: string }
  | { type: "toggle"; id: string; now: number }
  | { type: "move"; id: string; delta: -1 | 1 }
  | { type: "remove"; id: string; now: number }
  | { type: "undo"; now: number };

let idCounter = 0;
function newId(): string {
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

function isRunning(timer: Timer, now: number): boolean {
  return timer.status === "running" && timer.endAt > now;
}

function isDone(timer: Timer, now: number): boolean {
  return timer.status === "running" && timer.endAt <= now;
}

function remaining(timer: Timer, now: number): number {
  const ms = timer.status === "running" ? timer.endAt - now : timer.left;
  return Math.max(0, ms);
}

// Rounds up to whole seconds, so a timer never shows 0:00 before it is done.
function formatTime(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function parseTimer(value: unknown): Timer | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const { id, name, status } = record;
  if (typeof id !== "string" || typeof name !== "string") return null;
  if (status === "running") {
    const endAt = record.endAt;
    if (typeof endAt !== "number" || !Number.isFinite(endAt) || Math.abs(endAt) > MAX_TIME) return null;
    return { id, name, status, endAt };
  }
  if (status === "paused") {
    const left = record.left;
    if (typeof left !== "number" || !Number.isFinite(left) || left < 0 || left > MAX_TIME) return null;
    return { id, name, status, left };
  }
  return null;
}

// Returns the saved timers, or an empty list when the saved data is missing or damaged.
function load(): Timer[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const timers: Timer[] = [];
    const ids = new Set<string>();
    for (const item of data) {
      const timer = parseTimer(item);
      if (timer === null || ids.has(timer.id)) return [];
      ids.add(timer.id);
      timers.push(timer);
    }
    return timers;
  } catch {
    return [];
  }
}

function save(timers: Timer[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(timers));
  } catch {
    // Storage is full or blocked: the page keeps working without saving.
  }
}

function reducer(state: State, action: Action): State {
  const { timers } = state;
  switch (action.type) {
    case "add":
      return { ...state, timers: [...timers, action.timer] };

    case "rename":
      return {
        ...state,
        timers: timers.map((t) => (t.id === action.id ? { ...t, name: action.name } : t)),
      };

    case "toggle": {
      const timer = timers.find((t) => t.id === action.id);
      if (!timer || isDone(timer, action.now)) return state;
      const next: Timer =
        timer.status === "running"
          ? { id: timer.id, name: timer.name, status: "paused", left: timer.endAt - action.now }
          : { id: timer.id, name: timer.name, status: "running", endAt: action.now + timer.left };
      return { ...state, timers: timers.map((t) => (t.id === action.id ? next : t)) };
    }

    case "move": {
      const index = timers.findIndex((t) => t.id === action.id);
      const target = index + action.delta;
      if (index < 0 || target < 0 || target >= timers.length) return state;
      const copy = [...timers];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return { ...state, timers: copy };
    }

    case "remove": {
      const index = timers.findIndex((t) => t.id === action.id);
      if (index < 0) return state;
      // Only the last removed timer can be brought back, so this replaces any earlier undo.
      return {
        timers: timers.filter((_, i) => i !== index),
        undo: { timer: timers[index], index, until: action.now + UNDO_MS },
      };
    }

    case "undo": {
      const { undo } = state;
      if (!undo) return state;
      if (action.now >= undo.until) return { ...state, undo: null };
      const copy = [...timers];
      copy.splice(Math.min(undo.index, copy.length), 0, undo.timer);
      return { timers: copy, undo: null };
    }
  }
}

function TimerRow({
  timer,
  now,
  dispatch,
}: {
  timer: Timer;
  now: number;
  dispatch: Dispatch<Action>;
}) {
  const done = isDone(timer, now);
  const running = isRunning(timer, now);
  return (
    <li data-testid="timer" className="timer">
      <input
        data-testid="name"
        aria-label="Timer name"
        value={timer.name}
        onChange={(event) => dispatch({ type: "rename", id: timer.id, name: event.target.value })}
      />
      <span data-testid="time-left">{formatTime(remaining(timer, now))}</span>
      {done && <span data-testid="done">Done</span>}
      {!done && (
        <button
          data-testid="pause"
          type="button"
          onClick={() => dispatch({ type: "toggle", id: timer.id, now: Date.now() })}
        >
          {running ? "Pause" : "Resume"}
        </button>
      )}
      <button data-testid="up" type="button" onClick={() => dispatch({ type: "move", id: timer.id, delta: -1 })}>
        Up
      </button>
      <button data-testid="down" type="button" onClick={() => dispatch({ type: "move", id: timer.id, delta: 1 })}>
        Down
      </button>
      <button
        data-testid="remove"
        type="button"
        onClick={() => dispatch({ type: "remove", id: timer.id, now: Date.now() })}
      >
        Remove
      </button>
    </li>
  );
}

function App() {
  const [state, dispatch] = useReducer(reducer, undefined, (): State => ({ timers: load(), undo: null }));
  const [now, setNow] = useState(() => Date.now());
  const [newName, setNewName] = useState("");
  const [newMinutes, setNewMinutes] = useState("");

  // Redraw regularly so the times on the page are the real time left.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    save(state.timers);
  }, [state.timers]);

  // The running timer that ends first.
  let next: { name: string; endAt: number } | null = null;
  for (const t of state.timers) {
    if (t.status === "running" && t.endAt > now && (next === null || t.endAt < next.endAt)) {
      next = { name: t.name, endAt: t.endAt };
    }
  }

  const undoVisible = state.undo !== null && now < state.undo.until;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    const minutes = Number(newMinutes);
    if (name === "" || newMinutes.trim() === "" || !Number.isFinite(minutes) || minutes <= 0) return;
    const endAt = Date.now() + minutes * 60_000;
    if (!(endAt <= MAX_TIME)) return;
    dispatch({ type: "add", timer: { id: newId(), name, status: "running", endAt } });
    setNewName("");
    setNewMinutes("");
  }

  return (
    <>
      <h1>Kitchen timers</h1>

      <form className="new-timer" onSubmit={submit} noValidate>
        <label>
          Name{" "}
          <input data-testid="new-name" value={newName} onChange={(event) => setNewName(event.target.value)} />
        </label>
        <label>
          Minutes{" "}
          <input
            data-testid="new-minutes"
            type="number"
            step="any"
            value={newMinutes}
            onChange={(event) => setNewMinutes(event.target.value)}
          />
        </label>
        <button data-testid="start" type="submit">
          Start
        </button>
      </form>

      <p data-testid="next">
        {next ? `Next: ${next.name} in ${formatTime(next.endAt - now)}` : "Nothing is running"}
      </p>

      {undoVisible && (
        <p>
          <button data-testid="undo-remove" type="button" onClick={() => dispatch({ type: "undo", now: Date.now() })}>
            Undo
          </button>
        </p>
      )}

      <ul className="timers">
        {state.timers.map((timer) => (
          <TimerRow key={timer.id} timer={timer} now={now} dispatch={dispatch} />
        ))}
      </ul>
    </>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
