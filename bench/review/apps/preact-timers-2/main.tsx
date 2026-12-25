import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { effect, signal } from "@preact/signals";

type Timer = {
  id: string;
  name: string;
  status: "running" | "paused" | "done";
  endAt: number; // while running: the time (ms) when it ends
  leftMs: number; // while paused: the time (ms) that is left
};

const KEY = "kitchen-timers";
const UNDO_MS = 5000;

// Saved data is checked before use. Anything wrong means "start without it".
function isTimer(x: unknown): x is Timer {
  if (typeof x !== "object" || x === null) return false;
  const t = x as Record<string, unknown>;
  return (
    typeof t.id === "string" &&
    typeof t.name === "string" &&
    (t.status === "running" || t.status === "paused" || t.status === "done") &&
    typeof t.endAt === "number" &&
    Number.isFinite(t.endAt) &&
    typeof t.leftMs === "number" &&
    Number.isFinite(t.leftMs) &&
    t.leftMs >= 0
  );
}

function parseTimers(raw: string | null): Timer[] {
  if (raw === null) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const list: unknown[] = data;
    if (!list.every(isTimer)) return [];
    if (new Set(list.map((t) => t.id)).size !== list.length) return [];
    return list;
  } catch {
    return [];
  }
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function fmt(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const timers = signal<Timer[]>(parseTimers(readStorage()));
export const now = signal(Date.now());
const undo = signal<{ timer: Timer; index: number } | null>(null);
let undoTimeout: ReturnType<typeof setTimeout> | undefined;

// Save every change. A full storage is ignored; the page keeps working.
effect(() => {
  const value = JSON.stringify(timers.value);
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // storage is full or unavailable
  }
});

// Other tabs may change the saved timers.
window.addEventListener("storage", (event) => {
  if (event.key === KEY) timers.value = parseTimers(event.newValue);
});

// Runs often. Updates the clock and marks timers that reached 0 as done.
function tick() {
  const t = Date.now();
  now.value = t;
  if (timers.value.some((x) => x.status === "running" && x.endAt <= t)) {
    timers.value = timers.value.map((x) =>
      x.status === "running" && x.endAt <= t ? { ...x, status: "done", leftMs: 0 } : x,
    );
  }
}

function addTimer(name: string, minutes: number) {
  const ms = minutes * 60000;
  const timer: Timer = {
    id: newId(),
    name,
    status: "running",
    endAt: Date.now() + ms,
    leftMs: ms,
  };
  timers.value = [...timers.value, timer];
}

function rename(id: string, name: string) {
  timers.value = timers.value.map((x) => (x.id === id ? { ...x, name } : x));
}

function togglePause(id: string) {
  const t = Date.now();
  timers.value = timers.value.map((x) => {
    if (x.id !== id) return x;
    if (x.status === "running") {
      const left = x.endAt - t;
      return left <= 0
        ? { ...x, status: "done", leftMs: 0 }
        : { ...x, status: "paused", leftMs: left };
    }
    if (x.status === "paused") return { ...x, status: "running", endAt: t + x.leftMs };
    return x;
  });
}

function move(id: string, delta: number) {
  const list = [...timers.value];
  const i = list.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  timers.value = list;
}

function remove(id: string) {
  const list = timers.value;
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return;
  undo.value = { timer: list[i], index: i };
  timers.value = list.filter((x) => x.id !== id);
  clearTimeout(undoTimeout);
  undoTimeout = setTimeout(() => {
    undo.value = null;
  }, UNDO_MS);
}

function restore() {
  const u = undo.value;
  if (!u) return;
  clearTimeout(undoTimeout);
  undo.value = null;
  const list = [...timers.value];
  list.splice(Math.min(u.index, list.length), 0, u.timer);
  timers.value = list;
}

function nextText(list: Timer[], t: number): string {
  let best: Timer | undefined;
  for (const x of list) {
    if (x.status === "running" && (!best || x.endAt < best.endAt)) best = x;
  }
  return best ? `Next: ${best.name} in ${fmt(best.endAt - t)}` : "Nothing is running";
}

function Row({ t, index, count, at }: { t: Timer; index: number; count: number; at: number }) {
  const left =
    t.status === "running" ? t.endAt - at : t.status === "paused" ? t.leftMs : 0;
  return (
    <li data-testid="timer">
      <input
        data-testid="name"
        value={t.name}
        onInput={(event) => rename(t.id, event.currentTarget.value)}
      />
      <span data-testid="time-left">{fmt(left)}</span>
      {t.status === "done" && <span data-testid="done">Done</span>}
      {t.status !== "done" && (
        <button type="button" data-testid="pause" onClick={() => togglePause(t.id)}>
          {t.status === "running" ? "Pause" : "Resume"}
        </button>
      )}
      <button type="button" data-testid="up" disabled={index === 0} onClick={() => move(t.id, -1)}>
        Up
      </button>
      <button
        type="button"
        data-testid="down"
        disabled={index === count - 1}
        onClick={() => move(t.id, 1)}
      >
        Down
      </button>
      <button type="button" data-testid="remove" onClick={() => remove(t.id)}>
        Remove
      </button>
    </li>
  );
}

function App() {
  const [newName, setNewName] = useState("");
  const [newMinutes, setNewMinutes] = useState("");

  useEffect(() => {
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);

  function start(event: Event) {
    event.preventDefault();
    const name = newName.trim();
    const minutes = Number(newMinutes);
    if (!name || !(minutes > 0) || !Number.isFinite(minutes * 60000)) return;
    addTimer(name, minutes);
    setNewName("");
    setNewMinutes("");
  }

  const list = timers.value;
  const at = now.value;

  return (
    <div>
      <h1>Kitchen timers</h1>
      <form onSubmit={start}>
        <input
          data-testid="new-name"
          type="text"
          placeholder="Name"
          value={newName}
          onInput={(event) => setNewName(event.currentTarget.value)}
        />
        <input
          data-testid="new-minutes"
          type="text"
          inputMode="decimal"
          placeholder="Minutes"
          value={newMinutes}
          onInput={(event) => setNewMinutes(event.currentTarget.value)}
        />
        <button type="submit" data-testid="start">
          Start
        </button>
      </form>
      <p data-testid="next">{nextText(list, at)}</p>
      {undo.value && (
        <p>
          <button type="button" data-testid="undo-remove" onClick={restore}>
            Undo remove
          </button>
        </p>
      )}
      <ul>
        {list.map((t, index) => (
          <Row key={t.id} t={t} index={index} count={list.length} at={at} />
        ))}
      </ul>
    </div>
  );
}

render(<App />, document.querySelector("#app")!);
