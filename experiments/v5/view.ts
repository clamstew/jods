import { onChange, snap } from "./core.ts";

/** Call `draw(state)` now, and once after each round of changes. */
export function view<T extends object>(state: T, draw: (state: T) => void): () => void {
  let queued = false;
  let on = true;
  const run = () => {
    queued = false;
    if (on) draw(snap(state));
  };
  const off = onChange(state, () => {
    if (!queued) queueMicrotask(run);
    queued = true;
  });
  run();
  return () => {
    on = false;
    off();
  };
}

/** Remember the last result. Snapshots are only equal when nothing changed. */
export function memo<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let last: A | undefined;
  let out: R;
  return (...args) => {
    if (!last || args.some((arg, i) => arg !== last![i])) out = fn(...(last = args));
    return out;
  };
}
