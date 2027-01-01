import { createStore } from "../core/store/engine";
import type { Link } from "./index";

/**
 * The place for `persist()`. Every message has a key of its own, so two tabs that write at the same time do not take anything
 * from each other. If the device is full or does not allow it, all goes on without: the console says so, and `state.open` is false.
 */
export const saved = (key: string, storage?: Storage): Link & { state: { open: boolean; waiting: number } } => {
  const tab = Math.random().toString(36).slice(2), end = "/" + key, lines = new Set<string>();
  // On a server there is nobody to keep it for. New versions of Node have a storage, and there it would be the same one for all visitors
  const disk = (): any => globalThis.document && (storage || localStorage);
  const isOurs = (name: any) => /^jods:\w+$/.test(name?.split("/", 1)[0]) && name.slice(name.indexOf("/")) === end;
  const state = createStore({ open: true, waiting: 0 });
  let hear: any, time = 0, failed = 0; // failed: what was written last is not there. The next one has to have all
  let emptied = false; // by another tab, for example to sign out. Then nobody gets it back from here, until something is changed here
  const all = () => hear({ data: '{"hi":1}' });
  /** Takes in what is there and not known yet. First what has everything: in the rest can be what that tab did not know. */
  const look = (): void => {
    try {
      const found = Array.from(disk(), (_, i) => disk().key(i)!).filter((name) => isOurs(name) && !lines.has(name)).sort().map((line) => [line, quiet(disk().getItem(line)!)]);
      for (const whole of [true, false]) for (const [line, data] of found) if (isWhole(data) === whole) {
        lines.add(line);
        try {
          hear({ data });
        } catch (e) {
          // The others still count. The next one that is written has all, and this one goes
          console.error(`[jods] "${key}" has a damaged line on this device.`, e);
        }
      }
    } catch (e) {
      fail(e);
    }
  };
  const news = ({ key: name, newValue, storageArea }: StorageEvent): void => {
    if (storageArea !== disk()) return;
    emptied ||= name === null;
    if (!isOurs(name)) return;
    if (newValue === null) lines.delete(name!);
    else {
      lines.add(name!);
      hear({ data: emptied ? quiet(newValue) : newValue });
    }
  };
  // Not every browser tells a page in its cache what other pages have saved. So look when it comes back
  const back = (e: PageTransitionEvent): void => void (e.persisted && look());
  const fail = (e: unknown): void => {
    failed = 1;
    if (!state.open || !globalThis.document) return;
    console.error(`[jods] "${key}" is not saved on this device.`, e);
    state.open = false;
  };
  return {
    state,
    postMessage(data) {
      const whole = isWhole(data), name = "jods:" + (time = Math.max(time + 1, Date.now())).toString(36) + tab + end;
      const old: [string, string | null][] = [], write = () => disk().setItem(name, data);
      try {
        if (!whole) {
          // Somebody emptied the storage: what we know is only here
          if (failed || emptied || disk().getItem([...lines][0]) === null) return all();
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
        failed = 0;
        emptied = false;
        state.open = true;
      } catch (e) {
        if (!whole) return all();
        fail(e);
        try {
          for (const [line, text] of old) if (text && !lines.has(line)) {
            disk().setItem(line, quiet(text)); // or the others answer that, have no place for it either, and so on without end
            lines.add(line);
          }
        } catch {} // another tab took the place
      }
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      look();
      globalThis.addEventListener?.("storage", news);
      globalThis.addEventListener?.("pageshow", back);
    },
    removeEventListener() {
      globalThis.removeEventListener?.("storage", news);
      globalThis.removeEventListener?.("pageshow", back);
    },
  };
};
/** The same message, and nobody answers it. */
export const quiet = (data: string) => data.replace(/^\{"hi":1,/, "{");
/** This message has everything: what was written before can go. Only its beginning counts: the rest can be anything. */
export const isWhole = (data: string) => /^\{("hi":1,)?"all":1,/.test(data);
