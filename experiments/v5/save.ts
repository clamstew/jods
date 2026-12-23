import { onChange, replace, snap } from "./core.ts";
import { merge } from "./merge.ts";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/**
 * Keep `state` in storage. A save adds this tab's changes to what is stored
 * now, so two tabs can edit different fields. Data that can't be read is kept
 * under `<key>.backup`.
 */
export function save<T extends object>(
  state: T,
  key: string,
  {
    storage = localStorage as Storage,
    wait = 100,
    onError = console.error as (err: unknown) => void,
    load = (data: any): T => data, // check or upgrade old data; throw to refuse it
  } = {}
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let base = snap(state); // what this tab and storage last agreed on
  const read = (): T | undefined => {
    const text = storage.getItem(key);
    if (!text) return;
    try {
      return load(JSON.parse(text));
    } catch (err) {
      storage.setItem(key + ".backup", text);
      onError(err);
    }
  };
  const flush = () => {
    clearTimeout(timer);
    const mine = snap(state);
    if (mine === base) return;
    try {
      const next = merge(base, mine, read() ?? base);
      storage.setItem(key, JSON.stringify(next));
      base = next;
      replace(state, next, "save");
    } catch (err) {
      onError(err); // `base` has not moved, so the next save tries again
    }
  };
  try {
    const stored = read();
    if (stored) {
      const start = base;
      base = { ...start, ...stored };
      replace(state, base, "save");
    }
  } catch (err) {
    onError(err);
  }
  const off = onChange(state, (_next, _prev, origin) => {
    if (origin === "save") return;
    clearTimeout(timer);
    timer = setTimeout(flush, wait);
  });
  globalThis.addEventListener?.("pagehide", flush);
  return () => {
    off();
    flush();
    globalThis.removeEventListener?.("pagehide", flush);
  };
}
