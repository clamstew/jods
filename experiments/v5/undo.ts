import { onChange, replace, snap } from "./core.ts";
import { merge } from "./merge.ts";

/**
 * Undo for this user's own edits. Edits less than `wait` ms apart are one step.
 * Changes that came from elsewhere (sync, a load) stay when you undo.
 */
export function undo<T extends object>(state: T, { wait = 300, limit = 100 } = {}) {
  type Step = [before: T, after: T];
  const done: Step[] = [];
  const undone: Step[] = [];
  let last = -Infinity;
  const stop = onChange(state, (next, prev, origin) => {
    if (origin) return void (last = -Infinity);
    undone.length = 0;
    const now = Date.now();
    if (now - last < wait && done.length) done[done.length - 1][1] = next;
    else if (done.push([prev, next]) > limit) done.shift();
    last = now;
  });
  const move = (from: Step[], to: Step[]) => () => {
    const step = from.pop();
    if (!step) return;
    last = -Infinity;
    const now = snap(state);
    const next = merge(step[1], now, step[0]);
    replace(state, next, "undo");
    to.push([now, next]); // what really changed, which may be less than the step
  };
  return {
    undo: move(done, undone),
    redo: move(undone, done),
    /** End the current step, for example on blur. */
    mark: () => void (last = -Infinity),
    stop,
  };
}
