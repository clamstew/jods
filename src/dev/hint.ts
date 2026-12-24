import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/subscriber-bag";

const said = new Set<string>();
/** Say it once, not once per render. */
export function hint(text: string): void {
  if (said.has(text)) return;
  said.add(text);
  console.warn("[jods] " + text);
}

/** Look at a value without making the running reader follow it. */
export function untracked(check: () => void): void {
  const reader = getCurrentSubscriber();
  setCurrentSubscriber(null);
  try {
    check();
  } catch {
    // A value that cannot be looked at gets no hint
  } finally {
    setCurrentSubscriber(reader);
  }
}
