import { isComputed } from "../../index";
import { stateOf, storeOf, subscribe, untracked } from "../../core/store/engine";

/**
 * A subscriber that hears of every change, with the state after and before it. That is what
 * `onUpdate(store, (state, previous) => ...)` was until 5.0, written by hand.
 */
export function follow(s: any, fn: (state: any, previous: any) => unknown, options?: { skipInitialCall?: boolean }): () => void {
  const look = () => {
    const state: any = stateOf(storeOf(s)!);
    untracked(() => {
      for (const k in state)
        if (isComputed(state[k]))
          try {
            state[k] = s[k];
          } catch {
            // the function stays
          }
    });
    return state;
  };
  let was = untracked(look);
  return subscribe(storeOf(s), () => {
    const now = look(), before = was;
    was = now;
    fn(now, before);
  }, options?.skipInitialCall);
}
