import { computed, effect, signal } from "@preact/signals";

export type Status = "running" | "paused" | "done";

export interface Timer {
  id: string;
  name: string;
  status: Status;
  /** Time when a running timer ends (ms since epoch). Used only while running. */
  endAt: number;
  /** Time left while paused or done. Used only when not running. */
  remainingMs: number;
}

export interface Removed {
  timer: Timer;
  index: number;
}

const KEY = "kitchen-timers";
const UNDO_MS = 5000;
const MAX_MINUTES = 1_000_000;

function isTimer(value: unknown): value is Timer {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    (v.status === "running" || v.status === "paused" || v.status === "done") &&
    typeof v.endAt === "number" &&
    Number.isFinite(v.endAt) &&
    typeof v.remainingMs === "number" &&
    Number.isFinite(v.remainingMs) &&
    v.remainingMs >= 0
  );
}

/** Marks running timers whose end time has passed as done. Returns the same array if nothing changed. */
function settle(list: Timer[], at: number): Timer[] {
  let changed = false;
  const result = list.map((t) => {
    if (t.status === "running" && t.endAt <= at) {
      changed = true;
      return { ...t, status: "done" as const, remainingMs: 0 };
    }
    return t;
  });
  return changed ? result : list;
}

function loadTimers(): Timer[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return settle(saved.filter(isTimer), Date.now());
  } catch {
    return []; // damaged or unreadable: start without it
  }
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Time left in ms, measured against the given moment. */
export function remainingOf(t: Timer, at: number): number {
  return t.status === "running" ? Math.max(0, t.endAt - at) : t.remainingMs;
}

/** Formats ms as m:ss, rounding up so the time only shows 0:00 when done. */
export function formatTime(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const now = signal(Date.now());
export const timers = signal<Timer[]>(loadTimers());
export const removed = signal<Removed | null>(null);

export const nextTimer = computed<Timer | null>(() => {
  let best: Timer | null = null;
  for (const t of timers.value) {
    if (t.status === "running" && (best === null || t.endAt < best.endAt)) best = t;
  }
  return best;
});

// Save every change. A full storage just means nothing is saved.
effect(() => {
  const list = timers.value;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage full or unavailable
  }
});

// Keep the clock and the done-state current.
setInterval(() => {
  const at = Date.now();
  now.value = at;
  const next = settle(timers.value, at);
  if (next !== timers.value) timers.value = next;
}, 250);

// Follow changes made in other tabs.
window.addEventListener("storage", (event) => {
  if (event.key === KEY) timers.value = loadTimers();
});

/** Starts a timer. Returns false and starts nothing if the input is not valid. */
export function addTimer(name: string, minutes: number): boolean {
  const trimmed = name.trim();
  if (trimmed === "" || !Number.isFinite(minutes) || minutes <= 0 || minutes > MAX_MINUTES) {
    return false;
  }
  const ms = Math.round(minutes * 60_000);
  if (ms < 1) return false;
  const at = Date.now();
  const timer: Timer = {
    id: newId(),
    name: trimmed,
    status: "running",
    endAt: at + ms,
    remainingMs: ms,
  };
  timers.value = [...timers.value, timer];
  return true;
}

export function rename(id: string, name: string): void {
  timers.value = timers.value.map((t) => (t.id === id ? { ...t, name } : t));
}

export function togglePause(id: string): void {
  const at = Date.now();
  timers.value = timers.value.map((t) => {
    if (t.id !== id) return t;
    if (t.status === "running") {
      const left = Math.max(0, t.endAt - at);
      return left > 0
        ? { ...t, status: "paused" as const, remainingMs: left }
        : { ...t, status: "done" as const, remainingMs: 0 };
    }
    if (t.status === "paused") {
      return { ...t, status: "running" as const, endAt: at + t.remainingMs };
    }
    return t;
  });
}

export function move(id: string, delta: -1 | 1): void {
  const list = [...timers.value];
  const i = list.findIndex((t) => t.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  timers.value = list;
}

let undoTimer: ReturnType<typeof setTimeout> | undefined;

export function remove(id: string): void {
  const list = timers.value;
  const index = list.findIndex((t) => t.id === id);
  if (index < 0) return;
  timers.value = list.filter((t) => t.id !== id);
  removed.value = { timer: list[index], index };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    removed.value = null;
  }, UNDO_MS);
}

export function undoRemove(): void {
  const r = removed.value;
  if (!r) return;
  clearTimeout(undoTimer);
  removed.value = null;
  const list = [...timers.value];
  list.splice(Math.min(r.index, list.length), 0, r.timer);
  timers.value = settle(list, Date.now());
}
