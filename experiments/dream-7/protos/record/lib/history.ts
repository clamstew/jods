import { type Change, logOf } from "./log";

type Step = Change[];

/**
 * Undo and redo of what this tab did. Everything that one click or key press writes is one step,
 * and so is all that is typed into a field until it is left. What others changed stays.
 */
export function history(state: object, limit = 1000) {
  const log = logOf(state);
  const past: Step[] = [];
  const future: Step[] = [];
  let open: unknown; // the event, or the field somebody types into, of the last step
  let busy = false;

  log.readers.add((_, mine) => {
    if (!mine || busy) return;
    const { event } = log.home;
    const now = event && (event.type == "input" || event.target == open) ? event.target : event;
    if (now && now == open && past.length) past.at(-1)!.push(...mine);
    else if (past.push(mine) > limit) past.shift();
    open = now;
    future.length = 0;
  });
  // What an app writes when a field is left still belongs to what was typed.
  for (const left of ["change", "blur"]) globalThis.addEventListener?.(left, () => setTimeout(() => (open = 0)), true);

  const go = (from: Step[], to: Step[], back: boolean) => {
    log.flush();
    open = 0;
    busy = true;
    for (let step; (step = from.pop()); ) if (log.revert(step, back)) {
      to.push(step);
      break;
    }
    busy = false;
  };
  return {
    undo: () => go(past, future, true),
    redo: () => go(future, past, false),
    get canUndo() {
      log.flush();
      return past.length > 0;
    },
    get canRedo() {
      log.flush();
      return future.length > 0;
    },
  };
}
