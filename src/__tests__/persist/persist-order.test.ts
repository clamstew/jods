import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed } from "../../computed";
import { store } from "../../core/store";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";
import { clearPersisted } from "../../persist";
import { persist } from "../../test/withFilter";
import { createAPIStorage } from "../../persist/adapters";
import type { PersistStorage } from "../../persist";
import { flush } from "../../index";

const settle = () => vi.advanceTimersByTimeAsync(1000);

/** Async storage where the test decides when each operation finishes. */
function slow(initial?: string) {
  const data: Record<string, string> = initial ? { k: initial } : {};
  const open: Array<{ op: string; finish: (ok?: boolean) => void }> = [];
  const run = <T>(op: string, fn: () => T) =>
    new Promise<T>((ok, fail) =>
      open.push({
        op,
        finish: (good = true) =>
          good ? ok(fn()) : fail(new Error(`${op} failed`)),
      })
    );
  const storage: PersistStorage = {
    getItem: (k) => run(`get ${k}`, () => data[k] ?? null),
    setItem: (k, v) => run(`set ${v}`, () => void (data[k] = v)),
    removeItem: (k) => run(`remove ${k}`, () => void delete data[k]),
  };
  const finish = async (i = 0, ok = true) => {
    open.splice(i, 1)[0].finish(ok);
    await vi.advanceTimersByTimeAsync(0);
  };
  const finishAll = async () => {
    while (open.length) await finish();
  };
  return { data, open, storage, finish, finishAll };
}

function local() {
  const data: Record<string, string> = {};
  const storage: PersistStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
  return { data, storage };
}

describe("jods/persist ordering (#289)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stop() saves a waiting write at once", () => {
    const { data, storage } = local();
    const s = store({ n: 0 });
    const stop = persist(storage, s, { key: "k" }) as () => void;
    s.n = 1;
    flush();
    stop();
    flush();
    expect(data.k).toBe('{"n":1}');
  });

  it("stop() then clearPersisted() stays cleared", async () => {
    const { data, storage } = local();
    const s = store({ secret: "" });
    const stop = persist(storage, s, { key: "k" }) as () => void;
    s.secret = "token";
    stop();
    clearPersisted(storage, "k");
    await settle();
    expect(data).toEqual({});
  });

  it("clearPersisted() waits for the save in flight", async () => {
    const m = slow();
    const s = store({ secret: "" });
    const ready = persist(m.storage, s, { key: "k" });
    await m.finishAll();
    const stop = await ready;
    s.secret = "one";
    await vi.advanceTimersByTimeAsync(100);
    s.secret = "two";
    stop(); // "two" waits behind "one"
    const cleared = clearPersisted(m.storage, "k");
    flush();
    expect(m.open.map((o) => o.op)).toEqual(['set {"secret":"one"}']);
    await m.finishAll();
    await cleared;
    await settle();
    expect(m.data).toEqual({});
  });

  it("keeps keys written while loading, and saves them", async () => {
    const m = slow('{"draft":"old","theme":"dark"}');
    const s = store({ draft: "", theme: "light" });
    const ready = persist(m.storage, s, { key: "k" });
    s.draft = "typed";
    await m.finishAll();
    await ready;
    expect(json(s)).toEqual({ draft: "typed", theme: "dark" });
    await vi.advanceTimersByTimeAsync(100);
    await m.finishAll();
    expect(JSON.parse(m.data.k)).toEqual({ draft: "typed", theme: "dark" });
  });

  it("keeps the rest of an object or list the app wrote into while loading", async () => {
    const m = slow(
      '{"user":{"name":"Ann","theme":"dark","seen":1},"todos":["milk","mum"],"tags":["x"],"tabs":[{"id":7}],"view":["old"]}'
    );
    const s = store<any>({
      user: { name: "", theme: "light", seen: 0, draft: 1 },
      todos: [],
      tags: ["a", "b"],
      tabs: [{ id: 1 }],
      view: [],
      defaults: { cols: 3 },
    });
    const ready = persist(m.storage, s, { key: "k" });
    s.user.seen = 2;
    delete s.user.theme;
    s.todos.push("new");
    s.tags = ["b"]; // these two can't be matched up with the stored list
    s.tabs[0].active = true;
    s.view = s.defaults; // no longer a list
    await m.finishAll();
    await ready;
    const want = {
      user: { name: "Ann", seen: 2 },
      todos: ["milk", "mum", "new"],
      tags: ["x"],
      tabs: [{ id: 7 }],
      view: { cols: 3 },
      defaults: { cols: 3 },
    };
    expect(json(s)).toEqual(want);
    await vi.advanceTimersByTimeAsync(100);
    await m.finishAll();
    expect(JSON.parse(m.data.k)).toEqual(want);
  });

  it("gives the app its own values back, not copies", async () => {
    class Connection {
      send = () => "sent";
    }
    const { storage, finish } = slow('{"theme":"dark","ui":{"a":1}}');
    const s: any = store({ theme: "light", conn: null, at: null, ui: { a: 0 } });
    const ready = persist(storage, s, { key: "k", denyList: ["conn"] });
    s.conn = new Connection();
    s.at = new Date();
    const panel = (s.ui.panel = { open: false });
    await finish();
    await ready;
    expect(s.theme).toBe("dark");
    expect(s.conn.send()).toBe("sent");
    expect(s.at).toBeInstanceOf(Date);
    expect(json(s).ui).toEqual({ a: 1, panel });
  });

  it("merges a list the app added to; a new list gives way to the stored one", async () => {
    const { storage, finish } = slow('{"added":[1,2],"set":[9]}');
    const s: any = store({ added: [] as number[], set: [] as number[] });
    const ready = persist(storage, s, { key: "k" });
    s.added.push(3);
    s.set = [1, 2];
    await finish();
    await ready;
    expect(json(s)).toEqual({ added: [1, 2, 3], set: [9] });
  });

  it("a remount reports one failed read, and no unhandled rejection", async () => {
    const { storage, finish, finishAll } = slow('{"n":1}');
    const s: any = store({ n: 0 });
    const mounting = persist(storage, s, { key: "k" });
    await finish();
    s.n = 2;
    (await mounting)(); // this save is in flight during the remount
    const onError = vi.fn();
    const getItem = vi.fn().mockImplementation(async () => {
      throw new Error("down");
    });
    storage.getItem = getItem;
    const again = persist(storage, s, { key: "k", onError });
    await finishAll();
    await again;
    expect(getItem).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("createAPIStorage gives up after `timeout`, where the browser can", async () => {
    const seen: any[] = [];
    vi.stubGlobal("fetch", async (_: string, init: any) => {
      seen.push(init.signal);
      return { ok: false, status: 404 };
    });
    const api = createAPIStorage("/x", undefined, { timeout: 50 });
    await api.getItem("k");
    const { timeout } = AbortSignal;
    (AbortSignal as any).timeout = undefined;
    await api.getItem("k");
    AbortSignal.timeout = timeout;
    vi.unstubAllGlobals();
    expect(seen).toEqual([expect.any(AbortSignal), undefined]);
  });

  it("a list written over an empty value does not replace the stored list", async () => {
    const { storage, finish } = slow('{"todos":["a"],"done":["b"],"inbox":["m"]}');
    const s: any = store({ todos: null, inbox: [] as string[], done: null });
    const ready = persist(storage, s, { key: "k" });
    s.todos ??= [];
    s.todos.push("typed");
    s.done = s.inbox; // a list from another key
    await finish();
    await ready;
    expect(json(s)).toEqual({ todos: ["a"], done: ["b"], inbox: ["m"] });
  });

  it("loads when a computed starts to fail while loading", async () => {
    const m = slow('{"user":{"name":"ann"},"theme":"dark"}');
    const s = store<any>({ user: { name: "guest" }, theme: "light" });
    s.shout = computed(() => s.user.name.toUpperCase());
    const ready = persist(m.storage, s, { key: "k" });
    s.user = null;
    await m.finishAll();
    const stop = await ready;
    flush();
    expect(s.theme).toBe("dark");
    s.theme = "blue";
    await vi.advanceTimersByTimeAsync(100);
    await m.finishAll();
    expect(JSON.parse(m.data.k).theme).toBe("blue");
    stop();
  });

  it("stops waiting for a save that never settles", async () => {
    const m = slow();
    const s = store({ n: 0 });
    const ready = persist(m.storage, s, { key: "k" });
    await m.finishAll();
    const stop = await ready;
    s.n = 1;
    await vi.advanceTimersByTimeAsync(100);
    stop();
    const cleared = vi.fn();
    void Promise.resolve(clearPersisted(m.storage, "k")).then(cleared);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(m.open.map((o) => o.op)).toContain("remove k");
    m.open.splice(0, 1); // the stuck save
    await m.finishAll();
    expect(cleared).toHaveBeenCalled();
  });

  it("returns the stop function when reads are sync, even during a save", () => {
    const storage = {
      getItem: () => null,
      setItem: () => new Promise<void>(() => {}),
    };
    const s = store({ n: 0 });
    const stop = persist(storage, s, { key: "k" }) as () => void;
    s.n = 1;
    stop();
    flush();
    expect(persist(storage, s, { key: "k" })).toBeTypeOf("function");
  });

  it.each([1, 2])("loads every key when a subscriber throws (%i store)", async (n) => {
    const raw = '{"selected":2,"items":[{"id":1},{"id":2,"name":"b"}]}';
    const m = local();
    m.data.k = raw;
    const s = store<any>({ selected: 0, items: [{ id: 0, name: "" }] });
    onUpdate(s, () => void s.items.find((i: any) => i.id === s.selected).name);
    const onError = vi.fn();
    const stores = [s, store<any>({ other: 1 })].slice(0, n);
    persist(m.storage, stores, { key: "k", onError });
    flush();
    expect(json(s)).toEqual(JSON.parse(raw));
    s.items.push({ id: 3 });
    await settle();
    expect(JSON.parse(m.data.k)).toMatchObject({ items: { length: 3 } });
  });

  it("does not bring back a key deleted while loading", async () => {
    const m = slow('{"a":1,"b":2}');
    const s = store<any>({ a: 0, b: 0 });
    const ready = persist(m.storage, s, { key: "k" });
    delete s.b;
    await m.finishAll();
    await ready;
    expect(json(s)).toEqual({ a: 1 });
  });

  it("runs one save at a time and then sends only the latest", async () => {
    const m = slow();
    const s = store({ n: 0 });
    const ready = persist(m.storage, s, { key: "k" });
    await m.finishAll();
    await ready;
    for (const n of [1, 2, 3]) {
      s.n = n;
      await vi.advanceTimersByTimeAsync(100);
    }
    flush();
    expect(m.open.map((o) => o.op)).toEqual(['set {"n":1}']);
    await m.finish();
    expect(m.open.map((o) => o.op)).toEqual(['set {"n":3}']);
    await m.finish();
    expect(m.data.k).toBe('{"n":3}');
  });

  it("still sends the waiting save after one fails", async () => {
    const m = slow();
    const s = store({ n: 0 });
    const onError = vi.fn();
    const ready = persist(m.storage, s, { key: "k", onError });
    await m.finishAll();
    await ready;
    s.n = 1;
    await vi.advanceTimersByTimeAsync(100);
    s.n = 2;
    await vi.advanceTimersByTimeAsync(100);
    await m.finish(0, false);
    await m.finishAll();
    expect(onError.mock.calls.map((c) => c[1])).toEqual(["save"]);
    expect(m.data.k).toBe('{"n":2}');
  });

  it("a remount reads the save that was still in flight", async () => {
    const m = slow('{"n":1}');
    const a = store({ n: 0 });
    const ready = persist(m.storage, a, { key: "k" });
    await m.finishAll();
    const stop = await ready;
    a.n = 5;
    flush();
    stop();
    flush();
    const b = store({ n: 0 });
    const again = persist(m.storage, b, { key: "k" });
    await m.finishAll();
    await again;
    expect(b.n).toBe(5);
  });

  it("ends with the last write whatever order storage works in", async () => {
    let seed = 11;
    const rnd = (n: number) =>
      ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
    for (let run = 0; run < 500; run++) {
      const m = slow(rnd(2) ? '{"a":-1,"b":-1}' : undefined);
      const s = store({ a: 0, b: 0 });
      const wrote: Record<string, number> = {};
      const ready = Promise.resolve(persist(m.storage, s, { key: "k" }));
      let stop: (() => void) | undefined;
      ready.then((fn) => (stop = fn));
      for (let i = 1; i <= 8; i++) {
        const k = rnd(2) ? "a" : "b";
        if (rnd(2)) s[k] = wrote[k] = i;
        if (rnd(2)) await vi.advanceTimersByTimeAsync(rnd(150));
        if (m.open.length && rnd(2)) await m.finish(rnd(m.open.length));
      }
      while (!stop) await m.finishAll();
      if (rnd(2)) stop();
      await settle();
      await m.finishAll();
      await settle();
      await m.finishAll();
      const saved = JSON.parse(m.data.k ?? "{}");
      expect(json(s), `run ${run}`).toMatchObject(wrote);
      expect(saved, `run ${run}`).toMatchObject(wrote);
      if (!rnd(2)) continue;
      stop();
      const cleared = clearPersisted(m.storage, "k");
      while (m.open.length) await m.finishAll();
      await cleared;
      await settle();
      expect(m.data, `run ${run}`).toEqual({});
    }
  });
});
