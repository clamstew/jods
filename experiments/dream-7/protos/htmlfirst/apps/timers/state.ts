import { draw } from "jods";
import { saved } from "jods/saved";

/** A running timer has `endsAt`, a paused one has `endsAt: null` and the time in `left`. */
type Timer = { id: string; name: string; endsAt: number | null; left: number };

const isTimer = (timer: any) =>
  typeof timer?.id === "string" &&
  typeof timer.name === "string" &&
  typeof timer.left === "number" &&
  (timer.endsAt === null || typeof timer.endsAt === "number");

export const kitchen = saved("kitchen-timers", { timers: [] as Timer[] }, (data) =>
  data.timers.every(isTimer)
);
export const trash = { timer: null as Timer | null, at: 0, until: 0 };
export const draft = { name: "", minutes: null as number | null };

export const timeLeft = (timer: Timer) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - Date.now());
export const pauseLabel = (timer: Timer) => (timer.endsAt === null ? "Resume" : "Pause");

export function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function next() {
  const [first] = kitchen.timers
    .filter((timer) => timer.endsAt !== null && timeLeft(timer) > 0)
    .sort((a, b) => a.endsAt! - b.endsAt!);
  return first ? `Next: ${first.name} in ${format(timeLeft(first))}` : "Nothing is running";
}

export function start() {
  const name = draft.name.trim();
  const minutes = draft.minutes ?? 0;
  if (!name || minutes <= 0) return;
  const endsAt = Date.now() + minutes * 60_000;
  kitchen.timers.push({ id: crypto.randomUUID(), name, endsAt, left: 0 });
  Object.assign(draft, { name: "", minutes: null });
}

export function pauseOrResume(timer: Timer) {
  timer.left = timeLeft(timer);
  timer.endsAt = timer.endsAt === null ? Date.now() + timer.left : null;
}

export function move(timer: Timer, by: 1 | -1) {
  const from = kitchen.timers.indexOf(timer);
  const to = from + by;
  if (to < 0 || to >= kitchen.timers.length) return;
  kitchen.timers.splice(from, 1);
  kitchen.timers.splice(to, 0, timer);
}

export function remove(timer: Timer) {
  const at = kitchen.timers.indexOf(timer);
  kitchen.timers.splice(at, 1);
  Object.assign(trash, { timer, at, until: Date.now() + 5000 });
}

export function undoRemove() {
  if (trash.timer) kitchen.timers.splice(trash.at, 0, trash.timer);
  trash.timer = null;
}

setInterval(() => {
  if (trash.until <= Date.now()) trash.timer = null;
  draw();
}, 200);
