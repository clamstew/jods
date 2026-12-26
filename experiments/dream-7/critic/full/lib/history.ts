declare const __STEPS__: boolean, __TRAVEL__: boolean, __DIFF__: boolean, __FAST__: boolean;
import { G, isOpen, later, plain, restore, same, store, watch } from "./index";
import { diffSnapshots } from "../../../main/src/diff/walk";

let old: string | null = null; // the text of the field before the event
let cut = false; // the event took more than one letter away
const onInput = (event: any) => {
  const field = event.composedPath()[0], now = "" + (field.value ?? field.textContent);
  if (event.type === "beforeinput") return void (old = now);
  const size = old === null || event.isComposing ? 0 : old.length, both = Math.min(size, now.length);
  let start = 0, end = 0;
  while (start < both && old![start] === now[start]) start++;
  while (end < both - start && old![size - 1 - end] === now[now.length - 1 - end]) end++;
  cut = size - start - end > 1;
  old = null;
};
type Step = { state: any; timestamp: number; diff?: any };
export function history<T extends object>(state: T, { maxEntries = 50, throttleMs = 0, active = true } = {} as any) {
  if (__STEPS__) for (const name of ["beforeinput", "input"]) globalThis.addEventListener?.(name, onInput, true);
  let steps: Step[] = [{ state: plain(state), timestamp: Date.now() }];
  let at = 0, field: any, time = 0, timer: any;
  const can = store({ undo: false, redo: false, at: 0 });
  const tell = () => {
    can.undo = at > 0;
    can.redo = at < steps.length - 1;
    if (__TRAVEL__) can.at = at;
  };
  const look = (now?: any) => watch(null, () => {
    if (__TRAVEL__ && (!active || (throttleMs && now !== 1 && (timer ||= setTimeout(look, throttleMs, 1))))) return;
    if (__TRAVEL__) timer = clearTimeout(timer);
    if (__STEPS__ && isOpen()) return;
    now = plain(state);
    const last = steps[at];
    if (now === last.state) return;
    if (same(now, last.state)) return void (last.state = now);
    const event = globalThis.event as InputEvent | undefined;
    const typed = event?.inputType && event.composedPath()[0];
    const more = typed && typed === field && !(__STEPS__ && cut) && Date.now() - time < 1000 && at === steps.length - 1;
    field = typed;
    time = Date.now();
    steps = [...steps.slice(0, more ? at : at + 1), { state: now, timestamp: time }].slice(-maxEntries);
    at = steps.length - 1;
    if (__DIFF__ && at) steps[at].diff = diffSnapshots(steps[at - 1].state, now);
    tell();
  });
  const go = (to: number) => {
    look(1);
    field = null;
    if (!steps[to]) return;
    at = to;
    restore(steps[at].state);
    tell();
  };
  const stop = later(state, look);
  return {
    get canUndo() { return look(), can.undo; },
    get canRedo() { return look(), can.redo; },
    undo: () => (look(1), go(at - 1)),
    redo: () => (look(1), go(at + 1)),
    clear: () => ((steps = [{ state: plain(state), timestamp: Date.now() }]), (at = 0), tell()),
    destroy: stop,
    ...(__STEPS__ && { flush() { look(1); field = null; } }),
    ...(__TRAVEL__ && { travelTo: go, getEntries: () => (can.at, steps), getCurrentIndex: () => (look(), can.at) }),
    ...(__TRAVEL__ && { get entries() { return look(), can.at, steps; }, get currentIndex() { return look(), can.at; } }),
  };
}
