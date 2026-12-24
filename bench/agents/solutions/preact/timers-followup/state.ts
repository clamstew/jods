import { computed, effect, signal } from "@preact/signals";

/** `held` is set by "Pause all", so that "Resume all" finds the same timers. */
/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
export type Timer = { id: string; name: string; endsAt: number | null; left: number; held?: boolean };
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

export const timers = signal(load());
export const now = signal(Date.now());
export const removed = signal<{ timer: Timer; at: number; until: number } | null>(null);

setInterval(() => {
  now.value = Date.now();
  if (removed.value && removed.value.until <= now.value) removed.value = null;
}, 200);

effect(() => {
  const text = JSON.stringify(timers.value);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }
});

export const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - now.value);

export const next = computed(
  () =>
    timers.value
      .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
      .sort((a, b) => a.endsAt! - b.endsAt!)[0]
);

export function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function edit(id: string, values: Partial<Timer>) {
  timers.value = timers.value.map((timer) => (timer.id === id ? { ...timer, ...values } : timer));
}

export function start(name: string, minutes: number) {
  now.value = Date.now();
  const endsAt = now.value + minutes * 60_000;
  timers.value = [...timers.value, { id: crypto.randomUUID(), name, endsAt, left: 0 }];
}

export const rename = (id: string, name: string) => edit(id, { name });

export function pauseOrResume(timer: Timer) {
  now.value = Date.now();
  if (timer.endsAt === null) edit(timer.id, { endsAt: now.value + timer.left, held: false });
  else edit(timer.id, { endsAt: null, left: timeLeft(timer) });
}

export function plus(timer: Timer) {
  now.value = Date.now();
  if (timer.endsAt === null) edit(timer.id, { left: timer.left + 60_000 });
  else edit(timer.id, { endsAt: Math.max(timer.endsAt, now.value) + 60_000 });
}

export const held = computed(() => timers.value.some((timer) => timer.held));

export function pauseOrResumeAll() {
  now.value = Date.now();
  const pausing = Boolean(next.value);
  timers.value = timers.value.map((timer) => {
    if (!pausing) {
      return timer.held ? { ...timer, held: false, endsAt: now.value + timer.left } : timer;
    }
    const left = timeLeft(timer);
    return timer.endsAt !== null && left > 0
      ? { ...timer, held: true, endsAt: null, left }
      : { ...timer, held: false };
  });
}

export function sort() {
  now.value = Date.now();
  timers.value = timers.value.toSorted((a, b) => timeLeft(a) - timeLeft(b));
}

export function move(id: string, by: 1 | -1) {
  const list = [...timers.value];
  const from = list.findIndex((timer) => timer.id === id);
  const to = from + by;
  if (to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
  timers.value = list;
}

export function remove(timer: Timer) {
  removed.value = { timer, at: timers.value.indexOf(timer), until: Date.now() + 5000 };
  timers.value = timers.value.filter((other) => other !== timer);
}

export function undoRemove() {
  if (!removed.value) return;
  timers.value = timers.value.toSpliced(removed.value.at, 0, removed.value.timer);
  removed.value = null;
}
