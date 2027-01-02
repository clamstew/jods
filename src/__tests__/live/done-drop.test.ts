// #742: a later refused write must not hide an earlier allowed write that arrives after it.
import { afterEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { persist, sync } from "../../live";
import { serve } from "../../live/server";

afterEach(() => {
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
      return held.splice(0);
    },
    restore() {
      globalThis.addEventListener = add;
      globalThis.removeEventListener = remove;
    },
  };
};

const pair = () => {
  const aL: any = { message: [], open: [], close: [] }, bL: any = { message: [], open: [], close: [] };
  const mk = (mine: any, theirs: any) => ({
    readyState: 1,
    send(data: string) { queueMicrotask(() => theirs.message.forEach((f: any) => f({ data }))); },
    close() {},
    addEventListener(t: string, f: any) { (mine[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { mine[t] = (mine[t] || []).filter((x: any) => x !== f); },
  });
  return { client: mk(aL, bL), serverSock: mk(bL, aL) };
};

describe("jods/live refused high-water (#742)", () => {
  it("keeps an earlier allowed write when a later refused write is heard first", async () => {
    const room = rooms();
    const serverStore: any = store({ ok: 0 });
    const opts = { canWrite: (path: any[]) => path[0] !== "secret" };

    const tabA: any = store({ ok: 0 });
    const stopPersistA = persist(tabA, "room3", room.tab("A"));
    const stopSyncA = sync(tabA, () => {
      const { client, serverSock } = pair();
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const tabB: any = store({ ok: 0 });
    const stopPersistB = persist(tabB, "room3", room.tab("B"));
    await settle();

    room.hold();
    tabB.ok = 42;
    flush();
    await new Promise((r) => setTimeout(r, 5));
    tabB.secret = "no";
    flush();
    const [deliverOk, deliverSecret] = room.release();
    deliverSecret();
    await settle();
    deliverOk();
    await settle();

    try {
      expect(json(serverStore)).toEqual({ ok: 42 });
      expect(json(tabA)).toEqual({ ok: 42 });
      expect(json(tabB)).toEqual({ ok: 42 });
    } finally {
      stopPersistB();
      stopSyncA();
      stopPersistA();
      room.restore();
    }
  });
});
