import { beforeDraw, draw } from "jods";

/** Fills `state` from localStorage, saves each change, and follows the other tabs. `check` says if saved data can be used. */
export function saved<T extends object>(key: string, state: T, check: (data: any) => boolean): T {
  let last: string;
  const load = (text: string | null) => {
    if (text)
      try {
        const data = JSON.parse(text);
        if (check(data)) Object.assign(state, data);
        else throw 0;
      } catch {
        // Never write over what we could not read
        localStorage.setItem(`${key} (damaged)`, text);
      }
  };
  try {
    load(localStorage.getItem(key));
  } catch {
    // Storage is full or blocked
  }
  last = JSON.stringify(state);
  beforeDraw(() => {
    const now = JSON.stringify(state);
    if (now === last) return;
    last = now;
    try {
      localStorage.setItem(key, now);
    } catch (error) {
      console.warn(`"${key}" is not saved:`, error);
    }
  });
  addEventListener("storage", (event) => {
    if (event.key !== key) return;
    load(event.newValue);
    last = JSON.stringify(state);
    draw();
  });
  return state;
}
