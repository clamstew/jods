import type { Link } from "./index";

/**
 * Keeps the store on this device, with the changes that the server does not have yet: `sync(saved("board"), board)`.
 * Tabs that use the same key follow each other. Every message has a key of its own, so two tabs that write at the same time
 * do not take anything from each other.
 */
export function saved(key: string, storage: Storage = localStorage): Link {
  const tab = Math.random().toString(36).slice(2, 6), end = "/" + key, lines = new Set<string>();
  const isOurs = (name: any) => /^jods:\w+$/.test(name?.split("/", 1)[0]) && name.slice(name.indexOf("/")) === end;
  let hear: any, time = 0;
  const news = ({ key: name, newValue, storageArea }: StorageEvent): void => {
    if (storageArea !== storage || !isOurs(name)) return;
    if (newValue === null) lines.delete(name!);
    else {
      lines.add(name!);
      hear({ data: newValue });
    }
  };
  return {
    postMessage(data) {
      const whole = isWhole(data), old = [...lines], name = "jods:" + (time = Math.max(time + 1, Date.now())).toString(36) + tab + end;
      storage.setItem(name, data);
      lines.add(name);
      if (whole) {
        // It has all that was in them
        for (const line of old) storage.removeItem(line), lines.delete(line);
      } else if (old.length > 99) hear({ data: '{"hi":1}' });
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      for (const line of Object.keys(storage).filter(isOurs).sort()) lines.add(line), fn({ data: storage.getItem(line) });
      globalThis.addEventListener?.("storage", news);
    },
    removeEventListener: () => globalThis.removeEventListener?.("storage", news),
  };
}
/** This message has everything: what was written before can go. */
export const isWhole = (data: string) => /^\{("hi":1,)?"sure":.*,"ops":/s.test(data);
