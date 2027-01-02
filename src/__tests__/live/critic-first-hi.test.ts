// Critic findings on bc0ae745c and eb6c33c37: undo after a lost load-time tie, persist-only kept growth,
// two tabs offline before hi, and a delete whose later write is refused.
import { afterEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { history } from "../../history";
import { persist, sync } from "../../live";
import { record } from "../../live/changes";
import { serve } from "../../live/server";
import { closeAll, device } from "../helpers/device";

afterEach(() => {
  closeAll();
  localStorage.clear();
});

const settle = async () => {
  for (let i = 0; i < 10; i++) {
    flush();
    await new Promise((r) => setTimeout(r, 15));
  }
};

const rooms = () => {
  const backing = new Map<string, string>(), listeners = new Map<string, (e: any) => void>(), storages = new Map<string, Storage>();
  let current = "", holdDisk = false;
  const held: (() => void)[] = [];
  const add = globalThis.addEventListener, remove = globalThis.removeEventListener;
  globalThis.addEventListener = ((type: string, fn: any, opt?: any) => {
    if (type === "storage") listeners.set(current, fn);
    else add.call(globalThis, type, fn, opt);
  }) as any;
  globalThis.removeEventListener = ((type: string, fn: any, opt?: any) => {
    if (type === "storage") {
      for (const [k, v] of listeners) if (v === fn) listeners.delete(k);
    } else remove.call(globalThis, type, fn, opt);
  }) as any;
  const make = (tab: string): Storage => {
    const st: any = {
      get length() { return backing.size; },
      key: (i: number) => [...backing.keys()][i] ?? null,
      getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
      setItem(k: string, v: string) {
        backing.set(k, String(v));
        const ev = { key: k, newValue: String(v), storageArea: storages.get(tab) };
        const deliver = () => {
          for (const [other, fn] of listeners) if (other !== tab) fn({ ...ev, storageArea: storages.get(other) });
        };
        if (holdDisk) held.push(deliver);
        else queueMicrotask(deliver);
      },
      removeItem(k: string) {
        backing.delete(k);
        const ev = { key: k, newValue: null, storageArea: storages.get(tab) };
        const deliver = () => {
          for (const [other, fn] of listeners) if (other !== tab) fn({ ...ev, storageArea: storages.get(other) });
        };
        if (holdDisk) held.push(deliver);
        else queueMicrotask(deliver);
      },
    };
    storages.set(tab, st);
    return st;
  };
  return {
    tab(id: string) {
      current = id;
      return storages.get(id) || make(id);
    },
    hold() { holdDisk = true; },
    release() {
      holdDisk = false;
      while (held.length) held.shift()!();
    },
    restore() {
      globalThis.addEventListener = add;
      globalThis.removeEventListener = remove;
    },
  };
};

const pair = (hold: { server: boolean; held: (() => void)[] }) => {
  const aL: any = { message: [], open: [], close: [] }, bL: any = { message: [], open: [], close: [] };
  const client: any = {
    readyState: 1,
    send(data: string) {
      const deliver = () => bL.message.forEach((f: any) => f({ data }));
      if (hold.server) hold.held.push(deliver);
      else queueMicrotask(deliver);
    },
    close() { client.readyState = 3; },
    addEventListener(t: string, f: any) { (aL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { aL[t] = (aL[t] || []).filter((x: any) => x !== f); },
  };
  const serverSock: any = {
    readyState: 1,
    send(data: string) {
      const deliver = () => aL.message.forEach((f: any) => f({ data }));
      if (hold.server) hold.held.push(deliver);
      else queueMicrotask(deliver);
    },
    close() { serverSock.readyState = 3; },
    addEventListener(t: string, f: any) { (bL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { bL[t] = (bL[t] || []).filter((x: any) => x !== f); },
  };
  return { client, serverSock };
};

describe("jods/live Critic follow-up", () => {
  it.each([
    ["local", 0.1, 0.9],
    ["seed", 0.9, 0.1],
  ] as const)("undoes a write during load when the %s tab wins a same-millisecond tie", (_winner, seedRandom, localRandom) => {
    const wasNow = Date.now, wasRandom = Math.random, pinned = 1_700_000_000_000;
    Date.now = () => pinned;
    try {
      Math.random = () => seedRandom;
      const d = device(), seed: any = store({ n: 1, "a,b": 1, a: { b: 1 } });
      const seedTab = d.tab(), seedStop = persist(seed, "tie", seedTab.storage);
      seed.n = 2;
      seed["a,b"] = 2;
      seed.a.b = 3;
      flush();
      seedStop();

      Math.random = () => localRandom;
      const t = d.tab(), s: any = store({ n: 1, "a,b": 1, a: { b: 1 } }), h = history(s);
      const get = t.storage.getItem.bind(t.storage);
      let wrote = 0;
      t.storage.getItem = (name: string) => {
        const value = get(name);
        if (!wrote && name.startsWith("jods:")) {
          wrote = 1;
          s.n = 8;
          s["a,b"] = 8;
          s.a.b = 9;
        }
        return value;
      };
      const stop = persist(s, "tie", t.storage);
      flush();
      expect(wrote).toBe(1);
      expect(h.canUndo).toBe(true);
      h.undo();
      expect(json(s)).toEqual({ n: 2, "a,b": 2, a: { b: 3 } });
      stop();
    } finally {
      Date.now = wasNow;
      Math.random = wasRandom;
    }
  });

  it("keeps persist-only overwritten writes from piling up", () => {
    const s: any = store({ n: 0 });
    const stop = persist(s, "only", localStorage);
    for (let i = 1; i <= 500; i++) {
      s.n = i;
      flush();
    }
    expect(record(s).wait.size).toBeLessThan(5);
    expect(record(s).kept?.size ?? 0).toBeLessThan(5);
    stop();
  });

  it("two tabs offline before hi keep the allowed write after the later one is refused", async () => {
    const room = rooms();
    const holdA = { server: true, held: [] as (() => void)[] };
    const holdB = { server: true, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0 });
    const opts = { canWrite: (_path: any[], value: any) => value !== 2 };

    const tabA: any = store({ k1: 0 });
    const stopPersistA = persist(tabA, "two-pre-hi", room.tab("A"));
    const stopSyncA = sync(tabA, () => {
      const { client, serverSock } = pair(holdA);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const tabB: any = store({ k1: 0 });
    const stopPersistB = persist(tabB, "two-pre-hi", room.tab("B"));
    const stopSyncB = sync(tabB, () => {
      const { client, serverSock } = pair(holdB);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    tabA.k1 = 1;
    flush();
    await settle();
    expect(tabB.k1).toBe(1);
    tabB.k1 = 2;
    flush();
    await settle();
    expect(tabA.k1).toBe(2);

    holdA.server = false;
    holdB.server = false;
    while (holdA.held.length) holdA.held.shift()!();
    while (holdB.held.length) holdB.held.shift()!();
    await settle();

    try {
      expect(json(tabA)).toEqual({ k1: 1 });
      expect(json(tabB)).toEqual({ k1: 1 });
      expect(json(serverStore)).toEqual({ k1: 1 });
    } finally {
      stopSyncB();
      stopPersistB();
      stopSyncA();
      stopPersistA();
      room.restore();
    }
  });

  it("a refused write after a delete does not bring the old value back", async () => {
    const hold = { server: true, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "k1" && value === 2) };

    const tab: any = store({ k1: 0 });
    const stopPersist = persist(tab, "delete-refuse", localStorage);
    const stopSync = sync(tab, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    tab.k1 = 1;
    flush();
    delete tab.k1;
    flush();
    tab.k1 = 2;
    flush();
    expect(tab.k1).toBe(2);

    hold.server = false;
    while (hold.held.length) hold.held.shift()!();
    await settle();

    try {
      expect(json(tab)).toEqual({});
      expect(json(serverStore)).toEqual({});
    } finally {
      stopSync();
      stopPersist();
    }
  });
});
