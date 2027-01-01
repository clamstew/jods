// Server refusals must leave every tab and the stored copy. Repros from #707.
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

/** Shared localStorage with StorageEvent delivery to the other tabs, as in the formal repro. */
const rooms = () => {
  const backing = new Map<string, string>(), listeners = new Map<string, (e: any) => void>(), storages = new Map<string, Storage>();
  let current = "";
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
        const ev = { key: k, newValue: String(v), storageArea: null };
        queueMicrotask(() => {
          for (const [other, fn] of listeners) if (other !== tab) fn({ ...ev, storageArea: storages.get(other) });
        });
      },
      removeItem(k: string) {
        backing.delete(k);
        const ev = { key: k, newValue: null, storageArea: null };
        queueMicrotask(() => {
          for (const [other, fn] of listeners) if (other !== tab) fn({ ...ev, storageArea: storages.get(other) });
        });
      },
    };
    storages.set(tab, st);
    return st;
  };
  return {
    backing,
    tab(id: string) {
      current = id;
      return storages.get(id) || make(id);
    },
    restore() {
      globalThis.addEventListener = add;
      globalThis.removeEventListener = remove;
    },
  };
};

const pair = () => {
  const aL: any = { message: [], open: [], close: [] }, bL: any = { message: [], open: [], close: [] };
  const client: any = {
    readyState: 1,
    send(data: string) { queueMicrotask(() => bL.message.forEach((f: any) => f({ data }))); },
    close() { client.readyState = 3; queueMicrotask(() => { aL.close.forEach((f: any) => f()); bL.close.forEach((f: any) => f()); }); },
    addEventListener(t: string, f: any) { (aL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { aL[t] = (aL[t] || []).filter((x: any) => x !== f); },
  };
  const serverSock: any = {
    readyState: 1,
    send(data: string) { queueMicrotask(() => aL.message.forEach((f: any) => f({ data }))); },
    close() { serverSock.readyState = 3; queueMicrotask(() => { bL.close.forEach((f: any) => f()); aL.close.forEach((f: any) => f()); }); },
    addEventListener(t: string, f: any) { (bL[t] ||= []).push(f); },
    removeEventListener(t: string, f: any) { bL[t] = (bL[t] || []).filter((x: any) => x !== f); },
  };
  return { client, serverSock };
};

describe("jods/live refusals", () => {
  it("a write the server refuses is gone from peer tabs and from localStorage (#740)", async () => {
    const room = rooms();
    const start = () => ({ count: 0, rows: [{ id: "r1", text: "ok" }] });
    const serverStore: any = store(start());
    const opts = {
      canWrite(path: any[]) {
        if (path[0] === "secret") return false;
        if (path[0] === "rows" && path[1] === "bad") return false;
        return true;
      },
    };

    const tabA: any = store(start());
    const stopPersistA = persist(tabA, "room1", room.tab("A"));
    const stopSyncA = sync(tabA, () => {
      const { client, serverSock } = pair();
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const tabB: any = store(start());
    const stopPersistB = persist(tabB, "room1", room.tab("B"));
    await settle();

    tabB.secret = "hacked";
    await settle();
    expect(json(tabA)).toEqual(start());
    expect(json(tabB)).toEqual(start());
    tabA.rows.push({ id: "bad", text: "evil" });
    await settle();
    expect(json(tabA)).toEqual(start());
    expect(json(tabB)).toEqual(start());
    tabB.count = 1;
    await settle();

    const tabC: any = store(start());
    const stopPersistC = persist(tabC, "room1", room.tab("C"));
    await settle();

    const accepted = { count: 1, rows: [{ id: "r1", text: "ok" }] };
    try {
      expect(json(serverStore)).toEqual(accepted);
      expect(json(tabA)).toEqual(accepted);
      expect(json(tabB)).toEqual(accepted);
      expect(json(tabC)).toEqual(accepted);
      // The stored copy a new tab loads is the server-accepted state. The refusal itself may stay in `out`.
      for (const line of room.backing.values()) {
        const m = JSON.parse(line);
        expect(JSON.stringify(m.sure || [])).not.toContain("hacked");
        expect(JSON.stringify(m.ops || [])).not.toContain("hacked");
        expect(JSON.stringify(m.sure || [])).not.toContain("evil");
        expect(JSON.stringify(m.ops || [])).not.toContain("evil");
      }
    } finally {
      stopPersistC();
      stopPersistB();
      stopSyncA();
      stopPersistA();
      room.restore();
    }
  });
});
