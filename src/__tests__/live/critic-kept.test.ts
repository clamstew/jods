// Critic review of fcc0d5182: bounded kept on nested create/delete/recreate,
// no kept growth after sync stops or reload, refusal restore after restart,
// wait duplicate removal, and path-aware same().
import { afterEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { persist, sync } from "../../live";
import { record, same, shared, type Op } from "../../live/changes";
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

describe("jods/live Critic fcc0d5182 follow-up", () => {
  it("keeps kept bounded across 20 nested create, delete and recreate rounds", async () => {
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({});
    const clientStore: any = store({});
    const stop = sync(clientStore, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock);
      return client;
    });
    await settle();

    try {
      for (let i = 1; i <= 20; i++) {
        hold.server = true;
        clientStore.box = { a: i };
        flush();
        clientStore.box.a = i + 100;
        flush();
        delete clientStore.box;
        flush();
        clientStore.box = { a: i + 200 };
        flush();
        hold.server = false;
        while (hold.held.length) hold.held.shift()!();
        await settle();
      }
      expect(json(serverStore)).toEqual({ box: { a: 220 } });
      expect(json(clientStore)).toEqual({ box: { a: 220 } });
      expect(record(clientStore).wait.size).toBe(0);
      expect(record(clientStore).kept.size).toBe(0);
    } finally {
      stop();
    }
  });

  it("clears pruned ancestor kept entries on confirm even while another path stays pending", async () => {
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ other: 0 });
    const clientStore: any = store({ other: 0 });
    const stop = sync(clientStore, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock);
      return client;
    });
    await settle();

    try {
      hold.server = true;
      clientStore.box = { a: 1 };
      flush();
      delete clientStore.box;
      flush();
      clientStore.box = { a: 2 };
      flush();
      const boxDeliveries = hold.held.splice(0);
      // Queue an unrelated pending write that stays unconfirmed
      clientStore.other = 9;
      flush();
      // Confirm only the box ops
      hold.server = false;
      const otherDeliveries = hold.held.splice(0);
      hold.server = true;
      for (const fn of boxDeliveries) fn();
      // Deliver server's ack for box back to client while other stays held
      const acks = hold.held.splice(0);
      for (const fn of acks) fn();
      await new Promise((r) => setTimeout(r, 30));

      expect(record(clientStore).wait.size).toBeGreaterThan(0);
      expect(record(clientStore).kept.size).toBe(0);

      hold.server = false;
      for (const fn of otherDeliveries) fn();
      while (hold.held.length) hold.held.shift()!();
      await settle();
      expect(json(clientStore)).toEqual({ other: 9, box: { a: 2 } });
    } finally {
      stop();
    }
  });

  it("stops adding to kept after sync stops, and still restores on refusal after sync restarts", async () => {
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0, n: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "k1" && value > 10) };
    const clientStore: any = store({ k1: 0, n: 0 });
    const connect = () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    };

    const stop1 = sync(clientStore, connect);
    await settle();

    hold.server = true;
    clientStore.k1 = 1;
    flush();
    clientStore.k1 = 99;
    flush();
    expect(record(clientStore).kept.size).toBe(1);

    stop1();
    stop1(); // double stop must not underflow r.k
    expect(record(clientStore).k).toBe(0);
    expect(record(clientStore).kept.size).toBe(1);

    for (let i = 1; i <= 50; i++) {
      clientStore.n = i;
      flush();
    }
    expect(record(clientStore).kept.size).toBe(1);

    hold.server = false;
    hold.held.length = 0;
    const stop2 = sync(clientStore, connect);
    await settle();
    try {
      expect(json(serverStore)).toEqual({ k1: 1, n: 50 });
      expect(json(clientStore)).toEqual({ k1: 1, n: 50 });
      expect(record(clientStore).kept.size).toBe(0);
    } finally {
      stop2();
    }
  });

  it("does not grow kept after reload into persist-only mode or under peer sync", async () => {
    const d = device();
    const tab1 = d.tab();
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ n: 0 });
    const first: any = store({ n: 0 });
    const stopP1 = persist(first, "reloaded", tab1.storage);
    const stopS1 = sync(first, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock);
      return client;
    });
    await settle();
    first.n = 1;
    flush();
    await settle();
    stopS1();
    stopP1();

    const tab2 = d.tab();
    const reloaded: any = store({ n: 0 });
    const stopP2 = persist(reloaded, "reloaded", tab2.storage);
    try {
      expect(shared(record(reloaded))).toBe(true);
      expect(record(reloaded).k).toBe(0);
      for (let i = 2; i <= 101; i++) {
        reloaded.n = i;
        flush();
      }
      expect(record(reloaded).kept.size).toBe(0);
    } finally {
      stopP2();
    }

    const peer: any = store({ n: 0 });
    const peerLink: any = { postMessage() {}, addEventListener() {}, removeEventListener() {} };
    const stopPeer = sync(peer, peerLink);
    try {
      expect(record(peer).k).toBe(0);
      for (let i = 1; i <= 50; i++) {
        peer.n = i;
        flush();
      }
      expect(record(peer).kept.size).toBe(0);
    } finally {
      stopPeer();
    }
  });

  it("removes every matching duplicate copy from wait on confirmation", () => {
    const s: any = store({ a: 0 });
    const r = record(s);
    const op: Op = [10, "tab1", ["a"], 1];
    const dup1: Op = [10, "tab1", ["a"], 1];
    const dup2: Op = [10, "tab1", ["a"], 1];
    r.take([op], undefined, false);
    r.wait.add(dup1);
    r.wait.add(dup2);
    expect(r.wait.size).toBe(3);

    r.take([[10, "tab1", ["a"], 1]], undefined, true);
    expect(r.wait.size).toBe(0);
  });

  it("same() compares paths and does not confuse ops at different paths", () => {
    const a: Op = [10, "tab1", ["a"], 1];
    const aCopy: Op = [10, "tab1", ["a"], 1];
    const b: Op = [10, "tab1", ["b"], 1];
    const nested: Op = [10, "tab1", ["a", "b"], 1];
    const row1: Op = [10, "tab1", [[1]], 1];
    const row1Copy: Op = [10, "tab1", [[1]], 1];
    const row2: Op = [10, "tab1", [[2]], 1];

    expect(same(a, aCopy)).toBe(true);
    expect(same(row1, row1Copy)).toBe(true);
    expect(same(a, b)).toBe(false);
    expect(same(a, nested)).toBe(false);
    expect(same(row1, row2)).toBe(false);
    expect(same(undefined, a)).toBe(false);

    // Confirming ["a"] must not drop a wait entry at ["b"] with the same (n, who)
    const s: any = store({ a: 0, b: 0 });
    const r = record(s);
    r.take([a], undefined, false);
    r.wait.add(b);
    r.take([aCopy], undefined, true);
    expect(r.wait.has(b)).toBe(true);
  });

  const makeRooms = () => {
    const backing = new Map<string, string>(), listeners = new Map<string, (e: any) => void>(), storages = new Map<string, Storage>(), muted = new Set<string>();
    const pageshow = new Map<string, (e: any) => void>();
    let current = "";
    const add = globalThis.addEventListener, remove = globalThis.removeEventListener;
    globalThis.addEventListener = ((type: string, fn: any, opt?: any) => {
      if (type === "storage") listeners.set(current, fn);
      else if (type === "pageshow") pageshow.set(current, fn);
      else add.call(globalThis, type, fn, opt);
    }) as any;
    globalThis.removeEventListener = ((type: string, fn: any, opt?: any) => {
      if (type === "storage") {
        for (const [k, v] of listeners) if (v === fn) listeners.delete(k);
      } else if (type === "pageshow") {
        for (const [k, v] of pageshow) if (v === fn) pageshow.delete(k);
      } else remove.call(globalThis, type, fn, opt);
    }) as any;
    const make = (tab: string): Storage => {
      const st: any = {
        get length() { return backing.size; },
        key: (i: number) => [...backing.keys()][i] ?? null,
        getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
        setItem(k: string, v: string) {
          backing.set(k, String(v));
          const ev = { key: k, newValue: String(v) };
          queueMicrotask(() => {
            for (const [other, fn] of listeners) if (other !== tab && !muted.has(other)) fn({ ...ev, storageArea: storages.get(other) });
          });
        },
        removeItem(k: string) {
          backing.delete(k);
          const ev = { key: k, newValue: null };
          queueMicrotask(() => {
            for (const [other, fn] of listeners) if (other !== tab && !muted.has(other)) fn({ ...ev, storageArea: storages.get(other) });
          });
        },
      };
      storages.set(tab, st);
      return st;
    };
    return {
      tab(id: string) { current = id; return storages.get(id) || make(id); },
      mute(id: string, on: boolean) { if (on) muted.add(id); else muted.delete(id); },
      pageshow(id: string) { pageshow.get(id)?.({ persisted: true }); },
      restore() { globalThis.addEventListener = add; globalThis.removeEventListener = remove; },
    };
  };

  it("persist-only tab restores last confirmed value when synced tab's later write is refused", async () => {
    const room = makeRooms();
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "k1" && value > 1) };

    const storeA: any = store({ k1: 0 });
    const stopPA = persist(storeA, "confirmed-refusal", room.tab("A"));
    const stopSA = sync(storeA, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const storeB: any = store({ k1: 0 });
    const stopPB = persist(storeB, "confirmed-refusal", room.tab("B"));
    await settle();

    try {
      storeA.k1 = 1;
      flush();
      await settle();
      expect(json(serverStore)).toEqual({ k1: 1 });
      expect(json(storeA)).toEqual({ k1: 1 });
      expect(json(storeB)).toEqual({ k1: 1 });

      hold.server = true;
      storeA.k1 = 2;
      flush();
      await settle();
      expect(json(storeB)).toEqual({ k1: 2 });

      hold.server = false;
      while (hold.held.length) hold.held.shift()!();
      await settle();

      expect(json(serverStore)).toEqual({ k1: 1 });
      expect(json(storeA)).toEqual({ k1: 1 });
      expect(json(storeB)).toEqual({ k1: 1 });
      expect(record(storeB).u.size).toBe(0);
    } finally {
      stopPB();
      stopSA();
      stopPA();
      room.restore();
    }
  });

  it("persist-only tab repairs on persisted pageshow when it missed the refusal storage event", async () => {
    const room = makeRooms();
    const hold = { server: false, held: [] as (() => void)[] };
    const serverStore: any = store({ k1: 0 });
    const opts = { canWrite: (path: any[], value: any) => !(path[0] === "k1" && value > 1) };

    const storeA: any = store({ k1: 0 });
    const stopPA = persist(storeA, "pageshow-refusal", room.tab("A"));
    const stopSA = sync(storeA, () => {
      const { client, serverSock } = pair(hold);
      serve(serverStore, serverSock, opts);
      return client;
    });
    await settle();

    const storeB: any = store({ k1: 0 });
    const stopPB = persist(storeB, "pageshow-refusal", room.tab("B"));
    await settle();

    try {
      storeA.k1 = 1;
      flush();
      await settle();
      expect(json(storeB)).toEqual({ k1: 1 });

      hold.server = true;
      storeA.k1 = 2;
      flush();
      await settle();
      expect(json(storeB)).toEqual({ k1: 2 });

      // Simulate tab B in bfcache missing the refusal storage event
      room.mute("B", true);
      hold.server = false;
      while (hold.held.length) hold.held.shift()!();
      await settle();
      expect(json(serverStore)).toEqual({ k1: 1 });
      expect(json(storeA)).toEqual({ k1: 1 });
      expect(json(storeB)).toEqual({ k1: 2 });

      room.mute("B", false);
      room.pageshow("B");
      await settle();
      expect(json(storeB)).toEqual({ k1: 1 });
      expect(record(storeB).u.size).toBe(0);
    } finally {
      stopPB();
      stopSA();
      stopPA();
      room.restore();
    }
  });

  it("filters refused ops out of r.u before restoring on refusal", () => {
    const s: any = store({ k1: 0 });
    const r = record(s);
    const allowed: Op = [10, "tab1", ["k1"], 1];
    const refusedUnder: Op = [15, "tab1", ["k1"], 2];
    const refusedTop: Op = [20, "tab1", ["k1"], 3];
    r.take([allowed], undefined, true);
    r.u.add(allowed);
    r.u.add(refusedUnder);
    r.take([refusedTop], undefined, false);
    expect(s.k1).toBe(3);

    r.take([], undefined, true, [refusedUnder, refusedTop]);
    expect(s.k1).toBe(1);
    expect(r.u.size).toBe(0);
  });
});
