import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist/local";
import { sync } from "../../sync";

let mem: Map<string, string>;
let listeners: Map<string, Set<(event: any) => void>>;
let stops: Array<() => void>;

beforeEach(() => {
  vi.useFakeTimers();
  mem = new Map([["k", JSON.stringify({ x: 2, y: 0 })]]);
  listeners = new Map();
  stops = [];
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
    clear: () => mem.clear(),
  });
  vi.stubGlobal("addEventListener", (type: string, fn: (event: any) => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
  });
  vi.stubGlobal("removeEventListener", (type: string, fn: (event: any) => void) => {
    listeners.get(type)?.delete(fn);
  });
});

afterEach(() => {
  stops.reverse().forEach((stop) => stop());
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const saved = () => JSON.parse(mem.get("k")!);

function emit(type: string, event: any = {}) {
  for (const fn of [...(listeners.get(type) ?? [])]) fn({ ...event, type });
}

function otherTab(value: object, type = "storage") {
  mem.set("k", JSON.stringify(value));
  emit(type, type === "storage" ? { key: "k" } : {});
}

function attach(s: any) {
  const socket = {
    readyState: 1,
    send: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const stop = sync(socket as any, s, { throttleMs: 100 });
  stops.push(stop);
  return { stop, socket };
}

function setup(order: "persist-first" | "sync-first" = "persist-first") {
  const s = store({ x: 0, y: 0 });
  let connection: ReturnType<typeof attach>;
  let stopPersist: () => void;
  if (order === "sync-first") {
    connection = attach(s);
    stopPersist = persist(s, "k", { debounceMs: 70 });
    stops.push(stopPersist);
  } else {
    stopPersist = persist(s, "k", { debounceMs: 70 });
    stops.push(stopPersist);
    connection = attach(s);
  }
  vi.runAllTimers();
  connection.socket.send.mockClear();
  return { s, stopPersist, stopSync: connection.stop, socket: connection.socket };
}

describe("#430 repeated sync cleanup and saving while synced", () => {
  it.each(["storage", "pageshow"])(
    "stopping sync twice leaves %s takes enabled",
    (type) => {
      const { s, stopSync } = setup();
      stopSync();
      stopSync();
      otherTab({ x: 5, y: 0 }, type);
      expect(s.x).toBe(5);
    }
  );

  it("reattaching sync after stopping twice disables storage takes again", () => {
    const { s, stopSync } = setup();
    stopSync();
    stopSync();
    const again = attach(s);
    otherTab({ x: 1, y: 0 });
    expect(s.x).toBe(2);
    otherTab({ x: 1, y: 0 }, "pageshow");
    expect(s.x).toBe(2);
    again.stop();
    otherTab({ x: 6, y: 0 });
    expect(s.x).toBe(6);
  });

  it("stopping one sync twice keeps the other sync's storage protection", () => {
    const { s, stopSync: stopA } = setup();
    const { stop: stopB } = attach(s);
    stopA();
    stopA();
    otherTab({ x: 1, y: 0 });
    expect(s.x).toBe(2);
    stopB();
    otherTab({ x: 7, y: 0 });
    expect(s.x).toBe(7);
  });

  it.each(["debounce", "pagehide", "visibilitychange", "stopPersist"] as const)(
    "%s flush saves the current store without taking stale stored keys",
    (trigger) => {
      const { s, stopPersist, socket } = setup();
      expect({ x: s.x, y: s.y }).toEqual({ x: 2, y: 0 });

      otherTab({ x: 1, y: 0 });
      flush();
      expect(s.x).toBe(2);

      s.y = 99;
      flush();
      if (trigger === "debounce") vi.advanceTimersByTime(70);
      else if (trigger === "stopPersist") stopPersist();
      else emit(trigger);

      expect(s.x).toBe(2);
      expect(s.y).toBe(99);
      expect(saved()).toEqual({ x: 2, y: 99 });

      vi.runAllTimers();
      const sent = socket.send.mock.calls.map(([data]) => JSON.parse(data));
      expect(sent.some((message) => message.changes?.x)).toBe(false);
      expect(sent.some((message) => message.changes?.y)).toBe(true);
    }
  );

  it.each(["persist-first", "sync-first"] as const)(
    "%s: initial hydration loads stored values",
    (order) => {
      const { s } = setup(order);
      expect({ x: s.x, y: s.y }).toEqual({ x: 2, y: 0 });
      expect(saved()).toEqual({ x: 2, y: 0 });
    }
  );

  it.each(["storage", "pageshow"])(
    "%s while synced neither reads nor writes stale state",
    (type) => {
      const { s, socket } = setup();
      const get = vi.spyOn(localStorage, "getItem");
      const set = vi.spyOn(localStorage, "setItem");
      otherTab({ x: 1, y: 0 }, type);
      expect(s.x).toBe(2);
      expect(get).not.toHaveBeenCalled();
      expect(set).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(socket.send).not.toHaveBeenCalled();
      expect(saved()).toEqual({ x: 1, y: 0 });
    }
  );

  it("a flush takes stored changes again after sync stops", () => {
    const { s, stopSync } = setup();
    stopSync();
    flush();
    mem.set("k", JSON.stringify({ x: 8, y: 0 }));
    flush();
    s.y = 99;
    flush();
    vi.advanceTimersByTime(70);
    expect({ x: s.x, y: s.y }).toEqual({ x: 8, y: 99 });
    expect(saved()).toEqual({ x: 8, y: 99 });
  });
});
