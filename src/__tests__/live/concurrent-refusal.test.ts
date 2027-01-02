// A concurrent allowed write must survive when a later write is refused. Repro from #741.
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
    send(data: string) { queueMicrotask(() => aL.message.forEach((f: any) => f({ data }))); },
    close() { serverSock.readyState = 3; },
    addEventListener(t: string, f: any) { (bL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { bL[t] = (bL[t] || []).filter((x: any) => x !== f); },
  };
  return { client, serverSock };
};

describe("jods/live concurrent refusals", () => {
  it("an allowed write survives when a concurrent later write is refused (#741)", async () => {
    const room = rooms();
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ count: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "count" && value > 10) };

    const tabA: any = store({ count: 0 });
    const stopPersistA = persist(tabA, "room2", room.tab("A"));
    const stopSyncA = sync(tabA, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const tabB: any = store({ count: 0 });
    const stopPersistB = persist(tabB, "room2", room.tab("B"));
    await settle();

    room.hold();
    hold.server = true;
    tabB.count = 5;
    flush();
    await new Promise((r) => setTimeout(r, 5));
    tabA.count = 99;
    flush();
    room.release();
    await new Promise((r) => setTimeout(r, 15));
    hold.server = false;
    while (hold.held.length) hold.held.shift()!();
    await settle();

    try {
      expect(json(serverStore)).toEqual({ count: 5 });
      expect(json(tabA)).toEqual({ count: 5 });
      expect(json(tabB)).toEqual({ count: 5 });
    } finally {
      stopPersistB();
      stopSyncA();
      stopPersistA();
      room.restore();
    }
  });
});
