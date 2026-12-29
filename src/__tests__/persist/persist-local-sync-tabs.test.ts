/**
 * #430: persist/local + sync on one store in two tabs.
 * A value can reach the other tab through storage and through the server;
 * without a fix one path can overtake the other (lost last write or a loop).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist/local";
import { sync } from "../../sync";

afterEach(() => {
  vi.restoreAllMocks();
  try {
    localStorage.clear();
    flush();
  } catch {
    /* replaced */
  }
});

type Timer = { id: number; fn: () => void; ms: number; due: number; owner: string };

/**
 * Two tabs sharing localStorage and a delayed sync transport.
 * Timers keep their scheduled delay (`ms`) so formal TLC traces can fire them
 * the same way as formal/protocols/checkers/repro.mjs.
 */
function world(opts: {
  serverDelay: number;
  debounceMs?: number;
  throttleMs?: number;
  order?: "persist-first" | "sync-first";
  /** When false, storage events are not auto-fired (formal-style manual take). */
  autoTake?: boolean;
}) {
  const debounceMs = opts.debounceMs ?? 100;
  const throttleMs = opts.throttleMs ?? 100;
  const autoTake = opts.autoTake !== false;

  let timers: Timer[] = [];
  let timerId = 0;
  let now = 0;
  let disk: string | null = null;
  let current = "";
  let msgCount = 0;

  const hear: Record<string, (ev: StorageEvent) => void> = {};
  const pending: { to: string; data: string; at: number }[] = [];
  const stops: Array<() => void> = [];
  const sockets: Record<
    string,
    {
      onmessage: null | ((ev: { data: string }) => void);
      send: (data: string) => void;
    }
  > = {};
  const tabs: Record<
    string,
    { s: { x: number }; stopSync: () => void; stopPersist: () => void }
  > = {};

  globalThis.setTimeout = ((fn: any, ms?: number) => {
    const delay = ms || 0;
    const id = ++timerId;
    timers.push({ id, fn, ms: delay, due: now + delay, owner: current });
    flush();
    return id as any;
  }) as any;
  flush();
  globalThis.clearTimeout = ((id: any) => {
    timers = timers.filter((t) => t.id !== id);
  }) as any;
  flush();

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => (k === "k" ? disk : null),
      setItem: (_k: string, v: string) => {
        if (v === disk) return;
        disk = v;
        if (!autoTake) return;
        for (const [name, fn] of Object.entries(hear)) {
          if (name === current) continue;
          fn({ key: "k", type: "storage" } as StorageEvent);
        }
      },
      removeItem: () => {
        disk = null;
      },
      clear: () => {
        disk = null;
      },
      key: () => null,
      get length() {
        return disk ? 1 : 0;
      },
    },
  });

  const make = (name: string) => {
    current = name;
    const s = store({ x: 0 }) as any;
    const socket = {
      readyState: 1 as const,
      onmessage: null as null | ((ev: { data: string }) => void),
      addEventListener(type: string, fn: (ev: { data: string }) => void) {
        if (type === "message") socket.onmessage = fn;
      },
      removeEventListener(type: string) {
        if (type === "message") socket.onmessage = null;
      },
      send(data: string) {
        msgCount++;
        for (const other of Object.keys(sockets)) {
          if (other === name) continue;
          pending.push({ to: other, data, at: now + opts.serverDelay });
          flush();
        }
      },
    };
    sockets[name] = socket;
    flush();

    globalThis.addEventListener = ((type: string, fn: any) => {
      if (type === "storage") hear[name] = fn;
    }) as any;
    flush();
    globalThis.removeEventListener = ((type: string) => {
      if (type === "storage") delete hear[name];
    }) as any;
    flush();

    let stopPersist: () => void;
    let stopSync: () => void;
    if (opts.order === "sync-first") {
      stopSync = sync(socket as any, s, { throttleMs });
      stopPersist = persist(s, "k", { debounceMs });
    } else {
      stopPersist = persist(s, "k", { debounceMs });
      stopSync = sync(socket as any, s, { throttleMs });
    }
    tabs[name] = { s, stopSync, stopPersist };
    flush();
    stops.push(stopSync, stopPersist);
    flush();
    return s as { x: number };
  };

  const a = make("T1");
  const b = make("T2");

  const deliverDue = () => {
    for (let i = 0; i < pending.length; ) {
      if (pending[i].at > now) {
        i++;
        continue;
      }
      const { to, data } = pending.splice(i, 1)[0];
      current = to;
      sockets[to].onmessage?.({ data });
    }
  };

  const advance = (ms: number) => {
    const end = now + ms;
    while (now < end) {
      const nextTimer = timers.reduce((m, t) => Math.min(m, t.due), Infinity);
      const nextMsg = pending.reduce((m, p) => Math.min(m, p.at), Infinity);
      const next = Math.min(end, nextTimer, nextMsg);
      if (next === Infinity) {
        now = end;
        break;
      }
      const due = timers
        .filter((t) => t.due <= next)
        .sort((x, y) => x.due - y.due || x.id - y.id);
      now = next;
      for (const t of due) {
        timers = timers.filter((x) => x.id !== t.id);
        current = t.owner;
        t.fn();
      }
      deliverDue();
      if (next === end) break;
    }
  };

  /** Fire the pending timer of `owner` with this scheduled delay (formal style). */
  const fire = (owner: string, ms: number) => {
    const i = timers.findIndex((t) => t.owner === owner && t.ms === ms);
    if (i < 0)
      throw new Error(
        `no ${ms} ms timer for ${owner} (have ${timers.map((t) => `${t.owner}:${t.ms}`).join(",")})`
      );
    const [t] = timers.splice(i, 1);
    current = owner;
    t.fn();
  };

  const settle = (limit = 8000) => {
    let idle = 0;
    for (let t = 0; t < limit; t += 10) {
      advance(10);
      if (!pending.length && !timers.length) {
        idle += 10;
        if (idle >= 400) return true;
      } else idle = 0;
    }
    return !pending.length && !timers.length;
  };

  return {
    a,
    b,
    tabs,
    hear,
    pending,
    timers: () => timers,
    get msgCount() {
      return msgCount;
    },
    advance,
    fire,
    settle,
    take: (tab: "T1" | "T2") => {
      current = tab;
      hear[tab]?.({ key: "k", type: "storage" } as StorageEvent);
      flush();
    },
    deliver: (tab: "T1" | "T2") => {
      const i = pending.findIndex((m) => m.to === tab);
      if (i < 0) throw new Error(`no message for ${tab}`);
      const { data } = pending.splice(i, 1)[0];
      current = tab;
      sockets[tab].onmessage?.({ data });
    },
    quiet: () => !pending.length && !timers.length,
    values: () =>
      [a.x, b.x, disk ? JSON.parse(disk).x : null] as [
        number,
        number,
        number | null,
      ],
    write: (tab: "T1" | "T2", x: number) => {
      current = tab;
      (tab === "T1" ? a : b).x = x;
      flush();
    },
    stopSync: (tab: "T1" | "T2") => tabs[tab].stopSync(),
    end: () => {
      stops.splice(0).forEach((stop) => stop());
    },
  };
}

describe("#430 persist/local + sync in two tabs", () => {
  it("formal both-1: storage take is skipped while synced, last write kept", () => {
    // Pre-fix TLC trace ended on 1,1,1. With the fix, take is a no-op while
    // sync is active, so T2 stays at 0 until the server delivers 2.
    const w = world({
      serverDelay: 0,
      debounceMs: 70,
      throttleMs: 100,
      autoTake: false,
    });
    w.fire("T1", 100);
    flush();
    w.fire("T2", 100);
    flush();

    w.write("T1", 1);
    flush();
    w.fire("T1", 70);
    flush();
    w.take("T2");
    flush();
    expect(w.b.x).toBe(0);

    w.write("T1", 2);
    flush();
    w.fire("T1", 100);
    flush();
    w.deliver("T2");
    flush();
    w.fire("T2", 70);
    flush();
    // T2 may still have a sync throttle from applying 2; drain it.
    try {
      w.fire("T2", 100);
      flush();
    } catch {
      /* none */
    }
    expect(w.values()).toEqual([2, 2, 2]);
    w.end();
    flush();
  });

  it("formal both-2: skipped takes prevent the storage/sync loop", () => {
    const w = world({
      serverDelay: 0,
      debounceMs: 70,
      throttleMs: 100,
      autoTake: false,
    });
    w.fire("T1", 100);
    w.fire("T2", 100);

    w.write("T1", 1);
    w.fire("T1", 70);
    w.take("T2");
    expect(w.b.x).toBe(0);

    w.write("T1", 2);
    w.fire("T1", 100);
    w.deliver("T2");
    w.fire("T2", 70);

    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      w.take("T2");
      expect(w.b.x).toBe(2);
      seen.push(w.values().join(","));
    }
    w.end();

    expect(w.quiet()).toBe(true);
    expect(new Set(seen)).toEqual(new Set(["2,2,2"]));
  });

  it("lost last write: 300 ms server delay, 3 writes 400 ms apart", () => {
    const w = world({ serverDelay: 300 });
    w.write("T1", 1);
    flush();
    w.advance(400);
    flush();
    w.write("T1", 2);
    flush();
    w.advance(400);
    flush();
    w.write("T1", 3);
    flush();
    const settled = w.settle();
    const got = w.values();
    w.end();
    flush();
    expect(settled).toBe(true);
    expect(got).toEqual([3, 3, 3]);
  });

  it("non-settling loop case settles on the last write", () => {
    const w = world({ serverDelay: 150 });
    w.write("T1", 1);
    w.advance(170);
    w.write("T1", 2);
    const before = w.msgCount;
    const settled = w.settle(10000);
    const after = w.msgCount;
    const got = w.values();
    w.end();
    expect(settled).toBe(true);
    expect(after - before).toBeLessThan(40);
    expect(got).toEqual([2, 2, 2]);
  });

  it("matrix of delay + typing intervals all settle on the last write", () => {
    const delays = [50, 100, 150, 200, 250, 300, 400];
    const intervals = [50, 80, 100, 120, 150, 170, 200, 300, 400];
    const writesList = [2, 3];
    let passed = 0;
    let total = 0;
    const failures: string[] = [];

    for (const serverDelay of delays) {
      for (const interval of intervals) {
        for (const nWrites of writesList) {
          total++;
          const w = world({ serverDelay });
          for (let i = 1; i <= nWrites; i++) {
            w.write("T1", i);
            if (i < nWrites) w.advance(interval);
          }
          const settled = w.settle(8000);
          const [t1, t2, disk] = w.values();
          const ok =
            settled && t1 === nWrites && t2 === nWrites && disk === nWrites;
          if (ok) passed++;
          else
            failures.push(
              `delay=${serverDelay} interval=${interval} writes=${nWrites} -> ${t1},${t2},${disk} settled=${settled} msgs=${w.msgCount}`
            );
          w.end();
        }
      }
    }

    expect({ passed, total, failures: failures.slice(0, 15) }).toEqual({
      passed: total,
      total,
      failures: [],
    });
  });

  it.each(["persist-first", "sync-first"] as const)(
    "attach order %s still keeps the last write",
    (order) => {
      const w = world({ serverDelay: 300, order });
      w.write("T1", 1);
      flush();
      w.advance(400);
      flush();
      w.write("T1", 2);
      flush();
      w.advance(400);
      flush();
      w.write("T1", 3);
      flush();
      w.settle();
      flush();
      expect(w.values()).toEqual([3, 3, 3]);
      w.end();
      flush();
    }
  );

  it("stopSync() re-enables cross-tab storage takes", () => {
    const w = world({ serverDelay: 0, throttleMs: 0, debounceMs: 0 });
    w.stopSync("T1");
    flush();
    w.stopSync("T2");
    flush();
    w.write("T1", 7);
    flush();
    w.advance(20);
    flush();
    expect(w.b.x).toBe(7);
    w.end();
    flush();
  });

  it("persist/local alone still syncs across tabs via storage", () => {
    const hear: Array<(ev: StorageEvent) => void> = [];
    let disk: string | null = null;
    let writer: ((ev: StorageEvent) => void) | null = null;
    let now = 0;
    let timers: Timer[] = [];
    let timerId = 0;
    let owner = "";

    globalThis.setTimeout = ((fn: any, ms?: number) => {
      const delay = ms || 0;
      const id = ++timerId;
      timers.push({ id, fn, ms: delay, due: now + delay, owner });
      return id as any;
    }) as any;
    globalThis.clearTimeout = ((id: any) => {
      timers = timers.filter((t) => t.id !== id);
    }) as any;

    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => (k === "k" ? disk : null),
        setItem: (k: string, v: string) => {
          if (k !== "k") return;
          const prev = disk;
          disk = v;
          if (v === prev) return;
          for (const fn of hear) {
            if (fn === writer) continue;
            fn({ key: "k", type: "storage" } as StorageEvent);
          }
        },
        removeItem: () => {
          disk = null;
        },
        clear: () => {
          disk = null;
        },
        key: () => null,
        length: 0,
      },
    });
    globalThis.addEventListener = ((type: string, fn: any) => {
      if (type === "storage") hear.push(fn);
    }) as any;
    globalThis.removeEventListener = ((type: string, fn: any) => {
      if (type === "storage") {
        const i = hear.indexOf(fn);
        if (i >= 0) hear.splice(i, 1);
      }
    }) as any;

    const a = store({ x: 0 }) as any;
    const b = store({ x: 0 }) as any;
    owner = "A";
    const stopA = persist(a, "k", { debounceMs: 0 });
    writer = hear[0]!;
    owner = "B";
    const stopB = persist(b, "k", { debounceMs: 0 });

    owner = "A";
    a.x = 5;
    now += 10;
    for (const t of [...timers]) {
      if (t.due <= now) {
        timers = timers.filter((x) => x.id !== t.id);
        t.fn();
      }
    }
    flush();
    expect(b.x).toBe(5);
    expect(JSON.parse(disk!).x).toBe(5);
    stopA();
    stopB();
  });

  it("single tab still hydrates from localStorage and saves with sync attached", () => {
    let now = 0;
    let timers: Timer[] = [];
    let timerId = 0;
    globalThis.setTimeout = ((fn: any, ms?: number) => {
      const delay = ms || 0;
      const id = ++timerId;
      timers.push({ id, fn, ms: delay, due: now + delay, owner: "" });
      return id as any;
    }) as any;
    globalThis.clearTimeout = ((id: any) => {
      timers = timers.filter((t) => t.id !== id);
    }) as any;

    const mem = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => mem.set(k, v),
        removeItem: (k: string) => mem.delete(k),
        clear: () => mem.clear(),
        key: () => null,
        length: 0,
      },
    });
    globalThis.addEventListener = vi.fn() as any;
    globalThis.removeEventListener = vi.fn() as any;

    mem.set("k", JSON.stringify({ x: 9 }));
    const s = store({ x: 0 }) as any;
    const socket = {
      readyState: 1,
      send: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const stopP = persist(s, "k", { debounceMs: 0 });
    const stopS = sync(socket as any, s, { throttleMs: 0 });
    flush();
    expect(s.x).toBe(9);
    s.x = 11;
    now += 10;
    for (const t of [...timers]) {
      if (t.due <= now) {
        timers = timers.filter((x) => x.id !== t.id);
        t.fn();
      }
    }
    flush();
    expect(JSON.parse(mem.get("k")!).x).toBe(11);
    stopS();
    stopP();
  });

  it("syncing store A does not disable storage events on store B", () => {
    const disks: Record<string, string | null> = { a: null, b: null };
    const listeners: Array<(ev: StorageEvent) => void> = [];
    let now = 0;
    let timers: Timer[] = [];
    let timerId = 0;
    globalThis.setTimeout = ((fn: any, ms?: number) => {
      const delay = ms || 0;
      const id = ++timerId;
      timers.push({ id, fn, ms: delay, due: now + delay, owner: "" });
      return id as any;
    }) as any;
    globalThis.clearTimeout = ((id: any) => {
      timers = timers.filter((t) => t.id !== id);
    }) as any;

    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => disks[k] ?? null,
        setItem: (k: string, v: string) => {
          disks[k] = v;
        },
        removeItem: (k: string) => {
          disks[k] = null;
        },
        clear: () => {
          disks.a = disks.b = null;
        },
        key: () => null,
        length: 0,
      },
    });
    globalThis.addEventListener = ((type: string, fn: any) => {
      if (type === "storage") listeners.push(fn);
    }) as any;
    globalThis.removeEventListener = vi.fn() as any;

    const storeA = store({ x: 0 }) as any;
    const storeB = store({ y: 0 }) as any;
    const socket = {
      readyState: 1,
      send: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const stopPA = persist(storeA, "a", { debounceMs: 0 });
    const stopSA = sync(socket as any, storeA, { throttleMs: 0 });
    const stopPB = persist(storeB, "b", { debounceMs: 0 });
    const hearB = listeners[listeners.length - 1];

    disks.b = JSON.stringify({ y: 42 });
    hearB({ key: "b", type: "storage" } as StorageEvent);
    flush();
    expect(storeB.y).toBe(42);

    stopSA();
    stopPA();
    stopPB();
  });
});
