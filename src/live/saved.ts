import type { Link } from "./index";

/**
 * Keeps the store on this device, with the changes that the server does not have yet: `sync(saved("board"), board)`.
 * Tabs that use the same key follow each other. Every message has a key of its own, so two tabs that write at the same time
 * do not take anything from each other. If the device is full or does not allow it, all goes on without: you see that in the console.
 */
export function saved(key: string, storage?: Storage): Link {
  const tab = Math.random().toString(36).slice(2, 6), end = "/" + key, lines = new Set<string>(), disk = () => storage || localStorage;
  const isOurs = (name: any) => /^jods:\w+$/.test(name?.split("/", 1)[0]) && name.slice(name.indexOf("/")) === end;
  let hear: any, time = 0, failed = 0, told = 0; // failed: what was written last is not there. The next one has to have all
  const all = () => hear({ data: '{"hi":1}' });
  const news = ({ key: name, newValue, storageArea }: StorageEvent): void => {
    if (storageArea !== disk() || !isOurs(name)) return;
    if (newValue === null) lines.delete(name!);
    else {
      lines.add(name!);
      hear({ data: newValue });
    }
  };
  const fail = (e: unknown): void => {
    if (!told) console.error(`[jods] "${key}" is not saved on this device.`, e);
    failed = told = 1;
  };
  return {
    postMessage(data) {
      const whole = isWhole(data), name = "jods:" + (time = Math.max(time + 1, Date.now())).toString(36) + tab + end;
      const old: [string, string | null][] = [], write = () => disk().setItem(name, data);
      try {
        if (!whole) {
          if (failed) return all();
          write();
          if (lines.add(name).size > 99) all();
          return;
        }
        // It has all that was in the others
        for (const line of lines) old.push([line, disk().getItem(line)]);
        const drop = () => old.forEach(([line]) => (disk().removeItem(line), lines.delete(line)));
        try {
          write();
          drop();
        } catch {
          drop(); // they make place for it
          write();
        }
        lines.add(name);
        failed = told = 0;
      } catch (e) {
        if (!whole) return (failed = 1), all();
        fail(e);
        try {
          for (const [line, text] of old) if (text && !lines.has(line)) {
            disk().setItem(line, text);
            lines.add(line);
          }
        } catch {} // another tab took the place
      }
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      try {
        // First those that have everything: in the others can be what that tab did not know yet
        const found = Array.from(disk(), (_, i) => disk().key(i)!).filter(isOurs).sort().map((line) => [line, disk().getItem(line)!]);
        for (const whole of [true, false]) for (const [line, data] of found) if (isWhole(data) === whole) {
          lines.add(line);
          try {
            fn({ data });
          } catch (e) {
            // The others still count. The next one that is written has all, and this one goes
            console.error(`[jods] "${key}" has a damaged line on this device.`, e);
          }
        }
      } catch (e) {
        fail(e);
      }
      globalThis.addEventListener?.("storage", news);
    },
    removeEventListener: () => globalThis.removeEventListener?.("storage", news),
  };
}
/** This message has everything: what was written before can go. Only its beginning counts: the rest can be anything. */
export const isWhole = (data: string) => /^\{("hi":1,)?"all":1,/.test(data);
