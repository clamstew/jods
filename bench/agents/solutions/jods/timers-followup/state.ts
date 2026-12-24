import { computed, store } from "jods";
import { persist } from "jods/persist/local";

/** `held` is set by "Pause all", so that "Resume all" finds the same timers. */
/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
export type Timer = { id: string; name: string; endsAt: number | null; left: number; held?: boolean };

const isTimer = (timer: any) =>
  typeof timer?.id === "string" &&
  typeof timer.name === "string" &&
  typeof timer.left === "number" &&
  (timer.endsAt === null || typeof timer.endsAt === "number");

export const kitchen = store({ timers: [] as Timer[] });
persist(kitchen, "kitchen-timers", {
  validate: (data: any) => Array.isArray(data.timers) && data.timers.every(isTimer),
});

export const clock = store({ now: Date.now() });
export const trash = store({ timer: null as Timer | null, at: 0, until: 0 });

setInterval(() => {
  clock.now = Date.now();
  if (trash.timer && trash.until <= clock.now) trash.timer = null;
}, 200);

export const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - clock.now);

export const next = computed(
  () =>
    kitchen.timers
      .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
      .sort((a, b) => a.endsAt! - b.endsAt!)[0]
);

export function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function start(name: string, minutes: number) {
  clock.now = Date.now();
  const endsAt = clock.now + minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, endsAt, left: 0 });
}

export function pauseOrResume(timer: Timer) {
  clock.now = Date.now();
  if (timer.endsAt === null) {
    timer.endsAt = clock.now + timer.left;
    timer.held = false;
  } else {
    timer.left = timeLeft(timer);
    timer.endsAt = null;
  }
}

export function plus(timer: Timer) {
  clock.now = Date.now();
  if (timer.endsAt === null) timer.left += 60_000;
  else timer.endsAt = Math.max(timer.endsAt, clock.now) + 60_000;
}

export const held = computed(() => kitchen.timers.some((timer) => timer.held));

export function pauseOrResumeAll() {
  const pausing = Boolean(next());
  for (const timer of kitchen.timers) {
    if (pausing) {
      const running = timer.endsAt !== null && timeLeft(timer) > 0;
      if (running) pauseOrResume(timer);
      timer.held = running;
    } else if (timer.held) pauseOrResume(timer);
  }
}

export function sort() {
  clock.now = Date.now();
  kitchen.timers = kitchen.timers.toSorted((a, b) => timeLeft(a) - timeLeft(b));
}

const indexOf = (id: string) => kitchen.timers.findIndex((timer) => timer.id === id);

export function move(id: string, by: 1 | -1) {
  const from = indexOf(id);
  const to = from + by;
  if (to < 0 || to >= kitchen.timers.length) return;
  const [timer] = kitchen.timers.splice(from, 1);
  kitchen.timers.splice(to, 0, timer);
}

export function remove(id: string) {
  const at = indexOf(id);
  const [timer] = kitchen.timers.splice(at, 1);
  Object.assign(trash, { timer, at, until: Date.now() + 5000 });
}

export function undoRemove() {
  if (trash.timer) kitchen.timers.splice(trash.at, 0, trash.timer);
  trash.timer = null;
}
