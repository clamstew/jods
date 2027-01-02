// The same leaving cases Critic found in 6.x persist (#755), checked on jods/live.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist } from "../../live";
import { closeAll, device, open } from "../helpers/device";

const key = "app";
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

const liveKeys = (d: ReturnType<typeof device>) => [...d.data.keys()].filter((name) => name.endsWith("/" + key));
const pagehide = () => window.dispatchEvent(new Event("pagehide"));

describe("jods/live leaving (#755)", () => {
  it("does not bring cleared data back after stop during load and a logout clear", () => {
    const d = device(), seed = open(d, { n: 1 });
    seed.s.n = 7;
    flush();
    seed.stop();

    const t = d.tab(), s: any = store({ n: 1 });
    let stop: (() => void) | undefined;
    const stopOnLoad = onUpdate(s, () => stop?.());
    stop = persist(s, key, t.storage);
    stop();
    stopOnLoad();
    t.storage.clear();
    pagehide();
    flush();
    expect(liveKeys(d)).toEqual([]);
    const again: any = store({ n: 1 });
    const end = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 1 });
    end();
  });

  it("keeps a write made just before pagehide, without stop or flush", () => {
    const d = device(), a = open(d, { n: 1 });
    a.s.n = 4;
    pagehide();
    const again: any = store({ n: 1 });
    const end = persist(again, key, a.storage);
    expect(json(again)).toEqual({ n: 4 });
    end();
    a.stop();
  });

  it("does not lose a save or report an error twice when pagehide runs twice", () => {
    const d = device(80), t = d.tab(), errors: Error[] = [];
    const s: any = store({ n: 1, text: "short" });
    const stop = persist(s, key, t.storage, (error) => errors.push(error));
    s.text = "x".repeat(200);
    flush();
    const saved = errors.length;
    pagehide();
    pagehide();
    flush();
    expect(errors.length).toBe(saved);
    stop();

    const ok = device(), b = open(ok, { n: 1 });
    b.s.n = 5;
    pagehide();
    pagehide();
    b.stop();
    const again: any = store({ n: 1 });
    const end = persist(again, key, b.storage);
    expect(json(again)).toEqual({ n: 5 });
    end();
  });

  it("keeps this tab's later edit when another tab wrote the same key", () => {
    const d = device(), a = open(d, { name: "Ada" }), b = open(d, { name: "Ada" });
    a.s.name = "Bob";
    flush();
    const was = Date.now, later = Date.now() + 1;
    Date.now = () => later;
    try {
      b.s.name = "Anna";
      flush();
    } finally {
      Date.now = was;
    }
    b.hear();
    a.hear();
    expect([a.s.name, b.s.name]).toEqual(["Anna", "Anna"]);
    const again: any = store({ name: "Ada" });
    const end = persist(again, key, a.storage);
    expect(json(again)).toEqual({ name: "Anna" });
    end();
  });

  it("keeps a write made while the first load or a bfcache restore is reading", () => {
    const wasNow = Date.now, wasRandom = Math.random, pinned = 1_700_000_000_000;
    let spin = 0;
    Date.now = () => pinned;
    Math.random = () => ((spin = (spin + 1) % 997) + 1) / 1000;
    try {
        const d = device(), seed = open(d, { n: 1 });
        seed.s.n = 2;
        flush();
        seed.stop();

        const t = d.tab(), s: any = store({ n: 1 }), h = history(s);
        const get = t.storage.getItem.bind(t.storage);
        let wrote = 0;
        t.storage.getItem = (name: string) => {
          const value = get(name);
          if (!wrote && name.startsWith("jods:")) {
            wrote = 1;
            s.n = 8;
          }
          return value;
        };
        const stop = persist(s, key, t.storage);
        flush();
        expect(s.n).toBe(8);
        expect(h.canUndo).toBe(true);
        h.undo();
        expect(s.n).toBe(2);
        h.redo();
        expect(s.n).toBe(8);
        stop();
        const again: any = store({ n: 1 });
        const end = persist(again, key, t.storage);
        expect(json(again)).toEqual({ n: 8 });
        end();

        const cached = open(d, { n: 1 });
        cached.s.n = 3;
        flush();
        const other = open(d, { n: 1 });
        other.s.n = 6;
        flush();
        cached.news.length = 0;
        const read = cached.storage.getItem.bind(cached.storage);
        let typed = 0;
        cached.storage.getItem = (name: string) => {
          const value = read(name);
          if (!typed && name.startsWith("jods:")) {
            typed = 1;
            cached.s.n = 9;
          }
          return value;
        };
        cached.back();
        expect(cached.s.n).toBe(9);
        cached.stop();
        const last: any = store({ n: 1 });
        const done = persist(last, key, cached.storage);
        expect(json(last)).toEqual({ n: 9 });
        done();
    } finally {
      Date.now = wasNow;
      Math.random = wasRandom;
    }
  });

  it("does not let undo of one store restore another store's loaded value", () => {
    const wasNow = Date.now, wasRandom = Math.random, pinned = 1_700_000_000_000;
    let spin = 0;
    Date.now = () => pinned;
    Math.random = () => ((spin = (spin + 1) % 997) + 1) / 1000;
    try {
      const d = device();
      const seedB = open(d, { n: 1 }, "B");
      seedB.s.n = 2;
      flush();
      seedB.stop();
      const seedA = open(d, { n: 1 }, "A");
      seedA.s.n = 50;
      flush();
      seedA.stop();

      const t = d.tab(), a: any = store({ n: 1 }), b: any = store({ n: 1 }), hB = history(b);
      const get = t.storage.getItem.bind(t.storage);
      let nested = 0, stopB: (() => void) | undefined;
      t.storage.getItem = (name: string) => {
        const value = get(name);
        if (!nested && name.endsWith("/A")) {
          nested = 1;
          stopB = persist(b, "B", t.storage);
          b.n = 8;
        }
        return value;
      };
      const stopA = persist(a, "A", t.storage);
      flush();
      expect(b.n).toBe(8);
      hB.undo();
      expect(b.n).toBe(2);
      expect(a.n).toBe(50);
      stopA();
      stopB?.();
    } finally {
      Date.now = wasNow;
      Math.random = wasRandom;
    }
  });

  it("undoes a write during load to the loaded value of that path, not a path with a comma", () => {
    const wasNow = Date.now, wasRandom = Math.random, pinned = 1_700_000_000_000;
    let spin = 0;
    Date.now = () => pinned;
    Math.random = () => ((spin = (spin + 1) % 997) + 1) / 1000;
    try {
      const d = device(), seed = open(d, { "a,b": 1, a: { b: 1 } });
      seed.s["a,b"] = 2;
      seed.s.a.b = 3;
      flush();
      seed.stop();

      const t = d.tab(), s: any = store({ "a,b": 1, a: { b: 1 } }), h = history(s);
      const get = t.storage.getItem.bind(t.storage);
      let wrote = 0;
      t.storage.getItem = (name: string) => {
        const value = get(name);
        if (!wrote && name.startsWith("jods:")) {
          wrote = 1;
          s["a,b"] = 8;
          s.a.b = 9;
        }
        return value;
      };
      const stop = persist(s, key, t.storage);
      flush();
      expect(json(s)).toEqual({ "a,b": 8, a: { b: 9 } });
      h.undo();
      expect(json(s)).toEqual({ "a,b": 2, a: { b: 3 } });
      stop();
    } finally {
      Date.now = wasNow;
      Math.random = wasRandom;
    }
  });

  it("saves once and tells onUpdate once for each write during a bfcache restore", () => {
    const d = device(), cached = open(d, { n: 1 });
    cached.s.n = 3;
    flush();
    const other = open(d, { n: 1 });
    other.s.n = 6;
    flush();
    cached.news.length = 0;
    const read = cached.storage.getItem.bind(cached.storage);
    const set = cached.storage.setItem.bind(cached.storage);
    let typed = 0, saves = 0;
    const seen: number[] = [];
    onUpdate(cached.s, () => seen.push(cached.s.n));
    cached.storage.setItem = (name: string, value: string) => {
      if (typed) saves++;
      return set(name, value);
    };
    cached.storage.getItem = (name: string) => {
      const value = read(name);
      if (!typed && name.startsWith("jods:")) {
        typed = 1;
        cached.s.n = 8;
        flush();
        cached.s.n = 9;
        flush();
      }
      return value;
    };
    cached.back();
    expect(cached.s.n).toBe(9);
    expect(saves).toBe(2);
    expect(seen).toEqual([3, 8, 9]);
    cached.stop();
    other.stop();
  });
});
