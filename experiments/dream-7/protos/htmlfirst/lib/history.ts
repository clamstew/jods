import { beforeDraw } from "jods";

/** Undo and redo. What one event changes is one step. */
export function history<T extends object>(state: T, { limit = 500 } = {}) {
  const past: string[] = [];
  const future: string[] = [];
  let now = JSON.stringify(state);
  beforeDraw(() => {
    const json = JSON.stringify(state);
    if (json === now) return;
    past.push(now);
    if (past.length > limit) past.shift();
    future.length = 0;
    now = json;
  });
  const go = (from: string[], to: string[]) => {
    const json = from.pop();
    if (!json) return;
    to.push(now);
    now = json;
    const data = JSON.parse(json);
    for (const key of Object.keys(state)) if (!(key in data)) delete (state as any)[key];
    Object.assign(state, data);
  };
  return {
    undo: () => go(past, future),
    redo: () => go(future, past),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
