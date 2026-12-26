import { merge, now, raw, watchers } from "./state";

type Step = { before: string; after: string; visit?: object | null };

/**
 * Undo and redo for a state. What happens in one go is one step, and so is all typing
 * in one field until it is left. Changes from other tabs are no step, and undo leaves them alone.
 */
export function history(target: object, { limit = 100 } = {}) {
  const past: Step[] = [];
  const future: Step[] = [];
  let current = JSON.stringify(raw(target));

  const record = () => {
    const after = JSON.stringify(raw(target));
    if (after === current) return;
    if (now.step !== null) {
      const top = past.at(-1);
      if (top && now.step && top.visit === now.step) {
        top.after = after;
        if (top.before === after) past.pop();
      } else past.push({ before: current, after, visit: now.step });
      if (past.length > limit) past.shift();
      future.length = 0;
    }
    current = after;
  };
  watchers.add(record);

  const go = (from: Step[], to: Step[], here: "before" | "after", there: "before" | "after") => {
    record();
    const step = from.pop();
    if (!step) return;
    step.visit = undefined;
    merge(target, JSON.parse(step[here]), JSON.parse(step[there]));
    to.push(step);
    current = JSON.stringify(raw(target));
  };

  return {
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    undo: () => go(past, future, "after", "before"),
    redo: () => go(future, past, "before", "after"),
  };
}
