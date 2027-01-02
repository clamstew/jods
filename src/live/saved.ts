import { createStore } from "../core/store/engine";
import type { Link } from "./index";
import { holdWrites } from "./changes";
import { read } from "./message";

/**
 * The place for `persist()`. Every message has a key of its own, so two tabs that write at the same time do not take anything
 * from each other. If the device is full or does not allow it, all goes on without: the console says so, and `state.open` is false.
 */
export const saved = (key: string, storage?: Storage, onError?: (error: Error) => void): Link & { state: { open: boolean; waiting: number } } => {
  const tab = Math.random().toString(36).slice(2), end = "/" + key, lines = new Set<string>();
  // On a server there is nobody to keep it for. New versions of Node have a storage, and there it would be the same one for all visitors
  const disk = (): any => globalThis.document && (storage || localStorage);
  const isOurs = (name: any) => /^jods:\w+$/.test(name?.split("/", 1)[0]) && name.slice(name.indexOf("/")) === end;
  const state = createStore({ open: true, waiting: 0 });
  let hear: any, time = 0, failed = 0; // failed: what was written last is not there. The next one has to have all
  let emptied = false; // by another tab, for example to sign out. Then nobody gets it back from here, until something is changed here
  let hold = 0; // damaged and not written over yet: wait until something is changed here
  const kept = new Set<string>(); // damaged keys whose backup write failed
  const all = () => hear({ data: '{"hi":1}' });
  const hurt = (raw: string, e: unknown, line: string): void => {
    const err = e instanceof Error ? e : Error(typeof e === "string" ? e : "damaged saved line");
    try {
      if (disk().getItem(key + ".backup") == null) disk().setItem(key + ".backup", raw);
      kept.delete(line);
    } catch (fail) {
      kept.add(line);
      const why = fail instanceof Error ? fail : Error("backup");
      try {
        onError?.(why);
      } catch {}
    }
    console.error(`[jods] "${key}" has a damaged line on this device.`, err);
    if (process.env.NODE_ENV !== "production") console.warn(`[jods] "${key}.backup"`);
    try {
      onError?.(err);
    } catch {}
  };
  const broken = (data: string): boolean => {
    try {
      const m = read(data), num = (x: any) => x == null || typeof x === "number", ok = (x: any, f: (v: any) => any) => x == null || (Array.isArray(x) && x.every(f)), op = (v: any) => Array.isArray(v) && typeof v[0] === "number" && typeof v[1] === "string" && Array.isArray(v[2]), done = (v: any) => Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "number";
      return !m || typeof m !== "object" || Array.isArray(m) || !ok(m.ops, op) || !ok(m.sure, op) || !ok(m.out, op) || !ok(m.done, done) || (m.of != null && typeof m.of !== "string") || !num(m.at) || !num(m.from) || !num(m.to) || !num(m.ahead) || !num(m.now) || (m.all != null && m.all !== 1) || (m.hi != null && m.hi !== 1 && typeof m.hi !== "string") || !(m.hi || m.all || m.ops || m.sure || m.out || m.done || m.of || m.at != null || m.from != null || m.ahead != null);
    } catch {
      return true;
    }
  };
  const take = (data: string): void => {
    if (broken(data)) throw Error("damaged saved line");
    hear({ data });
  };
  /** Takes in what is there and not known yet. First what has everything: in the rest can be what that tab did not know. */
  const look = (): void => {
    holdWrites(1);
    try {
      const found = Array.from(disk(), (_, i) => disk().key(i)!).filter((name) => isOurs(name) && !lines.has(name)).sort().map((line) => [line, disk().getItem(line)!]);
      for (const whole of [true, false]) for (const [line, raw] of found) if (isWhole(quiet(raw)) === whole) {
        lines.add(line);
        const data = quiet(raw);
        try {
          take(data);
        } catch (e) {
          // The others still count. A line that threw is kept until something is changed here
          hurt(raw, e, line);
          hold = 1;
        }
      }
    } catch (e) {
      fail(e);
    } finally {
      holdWrites(0);
    }
  };
  const news = ({ key: name, newValue, storageArea }: StorageEvent): void => {
    if (storageArea !== disk()) return;
    emptied ||= name === null;
    if (!isOurs(name)) return;
    if (newValue === null) {
      lines.delete(name!);
      kept.delete(name!);
    }
    else {
      lines.add(name!);
      const data = emptied ? quiet(newValue) : newValue;
      try {
        take(data);
        kept.delete(name!);
      } catch (e) {
        hurt(newValue, e, name!);
        hold = 1;
      }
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
        const resume = hold;
        if (hold && whole) return; // damaged data stays until something is changed here
        hold = 0;
        if (!whole) {
          // Somebody emptied the storage: what we know is only here
          if (failed || emptied || disk().getItem([...lines][0]) === null) return all();
          write();
          lines.add(name);
          if (resume || lines.size - kept.size > 99) all(); // after damage, the next whole can replace the backed-up line
          return;
        }
        // It has all that was in the others
        for (const line of lines) old.push([line, disk().getItem(line)]);
        const drop = () => old.forEach(([line, text]) => kept.has(line) && text != null || (disk().removeItem(line), lines.delete(line), kept.delete(line)));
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
