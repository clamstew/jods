import { json, onUpdate, restore, same, store } from "./index";

export function history<T extends object>(state: T, { maxEntries = 50 } = {}) {
  let steps = [json(state)];
  let at = 0;
  let field: any; // the text field that the last step was typed in
  let time = 0;
  const can = store({ undo: false, redo: false });
  const tell = () => {
    can.undo = at > 0;
    can.redo = at < steps.length - 1;
  };
  const look = () => {
    const now = json(state);
    if (now === steps[at]) return;
    if (same(now, steps[at])) return void (steps[at] = now); // new objects with the same content
    const event = globalThis.event as InputEvent | undefined;
    const typed = event?.inputType && event.composedPath()[0];
    const more = typed && typed === field && Date.now() - time < 1000 && at === steps.length - 1;
    field = typed;
    time = Date.now();
    steps = [...steps.slice(0, more ? at : at + 1), now].slice(-maxEntries);
    at = steps.length - 1;
    tell();
  };
  const go = (by: 1 | -1) => {
    look();
    if (!steps[at + by]) return;
    at += by;
    field = null;
    restore(steps[at]);
    tell();
  };
  const stop = onUpdate(state, look);
  return {
    get canUndo() {
      return look(), can.undo;
    },
    get canRedo() {
      return look(), can.redo;
    },
    undo: () => go(-1),
    redo: () => go(1),
    clear: () => ((steps = [json(state)]), (at = 0), tell()),
    destroy: stop,
  };
}
