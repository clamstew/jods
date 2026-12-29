import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { clearPersisted } from "../../persist";
import { persist } from "../../test/withFilter";
import {
  createAPIStorage,
  createEncryptedStorage,
  createFallbackStorage,
} from "../../persist/adapters";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";
import type { PersistStorage } from "../../persist";
import { flush } from "../../index";

const GOOD = '{"todos":["a","b"],"version":1}';
const CUT_OFF = '{"todos":["a","b"]';
const boom = () => {
  throw new Error("boom");
};

function memory(data: Record<string, string> = {}) {
  const writes: string[] = [];
  const storage: PersistStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      writes.push(k);
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
  return { data, writes, storage };
}

const asAsync = (s: PersistStorage): PersistStorage => ({
  getItem: async (k) => s.getItem(k),
  setItem: async (k, v) => s.setItem(k, v),
  removeItem: async (k) => s.removeItem!(k),
});

const settle = () => vi.advanceTimersByTimeAsync(1000);

describe("jods/persist after a failed load", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const failures = [
    ["cut-off JSON", CUT_OFF, {}],
    ["a throwing migrate", GOOD, { version: 2, migrate: boom }],
    ["a throwing validate", GOOD, { validate: boom }],
    ["a rejecting validate", GOOD, { validate: () => false }],
  ] as const;

  describe.each(["sync", "async"])("%s storage", (mode) => {
    const open = (m: ReturnType<typeof memory>) =>
      mode === "sync" ? m.storage : asAsync(m.storage);

    it.each(failures)("keeps the stored value after %s", async (_n, raw, o) => {
      const m = memory({ k: raw });
      const s = store<any>({ todos: [] });
      const onError = vi.fn();
      await persist(open(m), s, { key: "k", onError, ...o });
      await settle();

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0][1]).toBe("load");
      expect(m.writes).toEqual([]);

      s.todos.push("mine");
      await settle();
      expect(JSON.parse(m.data.k).todos).toEqual(["mine"]);
      expect(m.data["k.backup"]).toBe(raw);
    });

    it("keeps the first and the latest backup when loading fails again", async () => {
      const m = memory({ k: GOOD });
      for (const text of ["one", "two", "three"]) {
        const s = store<any>({ todos: [] });
        const o = { key: "k", onError: () => {}, validate: () => false };
        const stop = await persist(open(m), s, o);
        s.todos.push(text);
        await settle();
        stop();
      }
      flush();
      expect(m.data["k.backup"]).toBe(GOOD);
      expect(JSON.parse(m.data["k.backup2"]).todos).toEqual(["two"]);
      expect(JSON.parse(m.data.k).todos).toEqual(["three"]);
    });

    it("makes one backup when the save after it fails", async () => {
      const m = memory({ k: CUT_OFF });
      const { setItem } = m.storage;
      m.storage.setItem = (k, v) => (k === "k" ? boom() : setItem(k, v));
      const s = store<any>({ todos: [] });
      await persist(open(m), s, { key: "k", onError: () => {} });
      s.todos.push("mine");
      await settle();
      m.storage.setItem = setItem;
      s.todos.push("more");
      await settle();
      expect(JSON.parse(m.data.k).todos).toEqual(["mine", "more"]);
      expect(m.data).toEqual({ k: m.data.k, "k.backup": CUT_OFF });
    });

    it("a store that the app reset does not save over what it has not seen", async () => {
      const m = memory({ k: GOOD });
      const { getItem } = m.storage;
      const storage = open({ ...m, storage: { ...m.storage, getItem: (k) => m.storage.getItem(k) } });
      const o = { key: "k", onError: () => {} };
      const s = store<any>({ todos: [] });
      const stop = await persist(storage, s, o);
      flush();
      expect(s.todos).toEqual(["a", "b"]);
      stop();
      const saved = m.data.k;

      s.todos = []; // a logout
      m.storage.getItem = boom;
      await persist(storage, s, o);
      s.todos.push("x");
      await settle();
      expect(m.data).toEqual({ k: saved });

      m.storage.getItem = getItem;
      s.todos.push("y");
      await settle();
      expect(JSON.parse(m.data.k).todos).toEqual(["x", "y"]);
      expect(m.data["k.backup"]).toBe(saved);
    });

    it("clearPersisted() removes the backups", async () => {
      const m = memory({ k: "{}", "k.backup": CUT_OFF, "k.backup2": CUT_OFF, other: "1" });
      await clearPersisted(open(m), "k");
      expect(m.data).toEqual({ other: "1" });
    });

    it("does not save over a value it could not back up", async () => {
      const m = memory({ k: CUT_OFF });
      const { setItem } = m.storage;
      m.storage.setItem = (k, v) =>
        k === "k.backup" ? boom() : setItem(k, v);
      const onError = vi.fn();
      const s = store<any>({ todos: [] });
      await persist(open(m), s, { key: "k", onError });
      s.todos.push("mine");
      await settle();
      expect(m.data).toEqual({ k: CUT_OFF });
      expect(onError.mock.calls.map((c) => c[1])).toEqual(["load", "save"]);

      m.storage.setItem = setItem;
      s.todos.push("more");
      await settle();
      expect(m.data["k.backup"]).toBe(CUT_OFF);
      expect(JSON.parse(m.data.k).todos).toEqual(["mine", "more"]);
    });
  });

  it("still loads and saves when getItem throws once", async () => {
    const m = memory({ k: GOOD });
    const { getItem } = m.storage;
    m.storage.getItem = boom;
    const onError = vi.fn();
    const s = store<any>({ todos: [] });
    persist(m.storage, s, { key: "k", onError });
    await settle();
    expect(m.data).toEqual({ k: GOOD });

    // Still unreadable: saving now could destroy something nobody has seen.
    s.todos.push("x");
    await settle();
    expect(m.data).toEqual({ k: GOOD });
    expect(onError.mock.calls.map((c) => c[1])).toEqual(["load", "save"]);

    m.storage.getItem = getItem;
    s.todos.push("y");
    await settle();
    expect(m.data["k.backup"]).toBe(GOOD);
    expect(JSON.parse(m.data.k).todos).toEqual(["x", "y"]);
  });

  it("does not PUT defaults after one 503", async () => {
    const calls: string[] = [];
    const server: Record<string, string> = { k: GOOD };
    let down = true;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const key = url.split("/").pop()!;
      calls.push(`${init?.method ?? "GET"} ${key}`);
      if (down) return new Response("", { status: 503 });
      if (init?.method === "PUT") server[key] = String(init.body);
      else if (!(key in server)) return new Response("", { status: 404 });
      return new Response(server[key]);
    });
    const onError = vi.fn();
    const s = store<any>({ todos: [] });
    await persist(createAPIStorage("https://x.test"), s, { key: "k", onError });
    await settle();
    expect(calls).toEqual(["GET k"]);
    expect(onError).toHaveBeenCalledWith(expect.any(Error), "load");

    down = false;
    s.todos.push("mine");
    await settle();
    expect(server["k.backup"]).toBe(GOOD);
    expect(JSON.parse(server.k)).toEqual({ todos: ["mine"] });
  });

  it("treats 404 as nothing stored", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await createAPIStorage("https://x.test").getItem("k")).toBe(null);
  });

  it("opening a second tab keeps the first tab's edit (#289)", async () => {
    const m = memory({ k: '{"t":"old"}' });
    const a = store({ t: "" });
    const b = store({ t: "" });
    persist(m.storage, a, { key: "k" });
    await settle();
    a.t = "new";
    await vi.advanceTimersByTimeAsync(50);
    persist(m.storage, b, { key: "k" });
    flush();
    expect(b.t).toBe("old");
    await settle();
    expect(m.data.k).toBe('{"t":"new"}');
  });

  it("opening a second tab keeps the first edit when nothing was stored", async () => {
    const m = memory();
    const a = store({ t: "" });
    persist(m.storage, a, { key: "k" });
    a.t = "new";
    await vi.advanceTimersByTimeAsync(50);
    persist(m.storage, store({ t: "" }), { key: "k" });
    await settle();
    expect(m.data.k).toBe('{"t":"new"}');
  });

  it.each([
    ["nothing is stored", undefined],
    ["the stored value is broken", CUT_OFF],
  ])("saves what was typed during an async load when %s", async (_n, raw) => {
    const m = memory(raw ? { k: raw } : {});
    const s = store({ t: "" });
    const ready = persist(asAsync(m.storage), s, { key: "k", onError: () => {} });
    s.t = "typed";
    await ready;
    await settle();
    expect(m.data.k).toBe('{"t":"typed"}');
    expect(m.data["k.backup"]).toBe(raw);
  });

  it("keeps encrypted data when the secret is wrong", async () => {
    const m = memory();
    const seal = {
      encrypt: (text: string, secret: string) => secret + text,
      decrypt: (text: string, secret: string) =>
        text.startsWith(secret) ? text.slice(secret.length) : null,
      logErrors: false,
    };
    const good = createEncryptedStorage(m.storage, "one:", seal as any);
    await good.setItem("k", GOOD);
    const before = { ...m.data };
    const s = store<any>({ todos: [] });
    const onError = vi.fn();
    const bad = createEncryptedStorage(m.storage, "two:", seal as any);
    await persist(bad, s, { key: "k", onError });
    s.todos.push("mine");
    await settle();
    expect(m.data).toEqual(before);
    expect(onError.mock.calls.map((c) => c[1])).toEqual(["load", "save"]);
  });

  it("createFallbackStorage uses the next storage when one can't be read", async () => {
    const down = memory({ k: '{"theme":"newest"}' });
    const broken = { ...down.storage, getItem: boom };
    const spare = memory();
    for (const theme of ["dark", "blue"]) {
      const s = store({ theme: "light" });
      const onError = vi.fn();
      const storage = createFallbackStorage([broken, spare.storage]);
      const stop = await persist(storage, s, { key: "k", onError });
      if (theme === "blue") expect(s.theme).toBe("dark");
      s.theme = theme;
      await settle();
      stop();
      flush();
      expect(spare.data.k).toBe(`{"theme":"${theme}"}`);
      expect(onError).not.toHaveBeenCalled();
    }
    // It still holds data nobody has seen
    flush();
    expect(down.data.k).toBe('{"theme":"newest"}');
  });

  it("createFallbackStorage keeps saving a key it has read, and every other key", async () => {
    const m = memory({ a: '{"n":1}', b: '{"n":1}' });
    let down = "";
    const flaky = {
      ...m.storage,
      getItem: (k: string) => (k === down ? boom() : m.storage.getItem(k)),
    };
    const storage = createFallbackStorage([flaky]);
    await storage.getItem("a");
    down = "a"; // one failed read after a good one
    await expect(storage.getItem("a")).rejects.toThrow("boom");
    down = "b"; // never read
    await expect(storage.getItem("b")).rejects.toThrow("boom");
    await storage.setItem("a", "new a");
    await storage.setItem("b", "new b");
    expect(m.data).toEqual({ a: "new a", b: '{"n":1}' });
  });

  it("createFallbackStorage backs up what a failed read hid, with a spare too", async () => {
    const m = memory({ doc: GOOD });
    let down = false;
    const api = {
      ...m.storage,
      getItem: (k: string) => (down ? boom() : m.storage.getItem(k)),
    };
    const storage = createFallbackStorage([api, memory({}).storage]);
    (await persist(storage, store<any>({ n: 0 }), { key: "doc" }))();
    down = true;
    const s = store<any>({ n: 0 });
    const errors: unknown[] = [];
    const stop = await persist(storage, s, {
      key: "doc",
      debounceMs: 0,
      onError: (_e, op) => void errors.push(op),
    });
    down = false;
    s.n = 7;
    await vi.advanceTimersByTimeAsync(200);
    stop();
    flush();
    expect(errors).toEqual(["load"]);
    expect(JSON.parse(m.data["doc.backup"]).todos).toEqual(["a", "b"]);
  });

  it("loads async data when a computed fails on the default state", async () => {
    const m = memory({ k: '{"user":{"name":"ann"},"theme":"dark"}' });
    const s = store<any>({ user: null, theme: "light" });
    s.shout = computed(() => s.user.name.toUpperCase());
    const storage = { ...m.storage, getItem: async (k: string) => m.storage.getItem(k) };
    const stop = await persist(storage, s, { key: "k", debounceMs: 0 });
    flush();
    expect([s.theme, s.shout]).toEqual(["dark", "ANN"]);
    s.theme = "blue";
    await vi.advanceTimersByTimeAsync(200);
    stop();
    flush();
    expect(JSON.parse(m.data.k).theme).toBe("blue");
  });

  it("clearPersisted throws when the backup can be read but not removed", () => {
    const m = memory({ k: GOOD, "k.backup": GOOD });
    const removeItem = (k: string) =>
      k === "k.backup" ? boom() : m.storage.removeItem!(k);
    expect(() => clearPersisted({ ...m.storage, removeItem }, "k")).toThrow("boom");
  });

  it("createFallbackStorage reports the error when no storage can be read", async () => {
    const broken = { ...memory({ k: GOOD }).storage, getItem: boom };
    const storage = createFallbackStorage([broken, broken]);
    await expect(storage.getItem("k")).rejects.toThrow("boom");
  });

  it("loads async state that JSON.stringify can't handle", async () => {
    const big = {
      serialize: (v: unknown) =>
        JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)),
      deserialize: (v: string) =>
        JSON.parse(v, (_k, x) => (/^\d+n$/.test(x) ? BigInt(x.slice(0, -1)) : x)),
    };
    const m = memory({ k: '{"balance":"5n"}' });
    const s = store<any>({ balance: 0n });
    s.self = null;
    await persist(asAsync(m.storage), s, { key: "k", ...big });
    expect(s.balance).toBe(5n);
    s.balance = 7n;
    await settle();
    expect(m.data.k).toContain('"7n"');
  });

  it("clearPersisted removes a backup it cannot read", async () => {
    const m = memory({ k: GOOD, "k.backup": GOOD });
    const flaky = {
      ...m.storage,
      getItem: (k: string) => (k === "k" ? m.data.k : boom()),
    };
    await clearPersisted(flaky, "k");
    expect(m.data).toEqual({});
    Object.assign(m.data, { k: GOOD, "k.backup": GOOD });
    await clearPersisted(asAsync(flaky), "k");
    expect(m.data).toEqual({});
  });

  it("clearPersisted works on storage that refuses unknown keys", async () => {
    const m = memory({ k: GOOD });
    const strict = {
      ...m.storage,
      getItem: (k: string) => (k === "k" ? m.data.k : boom()),
    };
    await clearPersisted(strict, "k");
    m.data.k = GOOD;
    await clearPersisted(asAsync(strict), "k");
    expect(m.data).toEqual({});
  });

  it("saves on load only when the stored value should change", async () => {
    const m = memory({ k: '{"a":1,"token":"x"}' });
    persist(m.storage, store({ a: 0 }), { key: "k", sensitiveKeys: ["token"] });
    await settle();
    expect(m.data.k).toBe('{"a":1}');

    const n = memory({ k: '{"a":1}' });
    const s = store({ a: 0 });
    persist(n.storage, s, { key: "k" });
    await settle();
    expect(n.writes).toEqual([]);
    s.a = 2;
    await settle();
    s.a = 1;
    await settle();
    expect(n.writes).toEqual(["k", "k"]);
    expect(n.data.k).toBe('{"a":1}');
  });

  describe.each([
    ["local", "localStorage", persistLocal as typeof persistSession],
    ["session", "sessionStorage", persistSession],
  ] as const)("jods/persist/%s", (_name, kind, lean) => {
    beforeEach(() => globalThis[kind].clear());

    it.each([
      ["cut-off JSON", CUT_OFF, {}],
      ["a throwing migrate", GOOD, { version: 2, migrate: boom }],
      ["a value that is not an object", "[1]", {}],
    ])("backs up the stored value after %s", async (_n, raw, o) => {
      const area = globalThis[kind];
      area.setItem("k", raw);
      const s = store<any>({ todos: [] });
      const stop = lean(s, "k", o);
      await settle();
      expect(area.getItem("k")).toBe(raw);
      expect(area.getItem("k.backup")).toBe(null);
      s.todos.push("mine");
      await settle();
      expect(JSON.parse(area.getItem("k")!).todos).toEqual(["mine"]);
      expect(area.getItem("k.backup")).toBe(raw);
      stop();
    });

    it("starts fresh, with no backup, on a new version with no migrate", async () => {
      const area = globalThis[kind];
      area.setItem("k", GOOD);
      const s = store<any>({ todos: [] });
      const stop = lean(s, "k", { version: 2 });
      s.todos.push("mine");
      await settle();
      expect(area.getItem("k")).toBe('{"todos":["mine"],"version":2}');
      expect(area.length).toBe(1);
      stop();
    });

    it("makes no backup after a normal load", async () => {
      const area = globalThis[kind];
      area.setItem("k", GOOD);
      const s = store<any>({ todos: [] });
      const stop = lean(s, "k");
      s.todos.push("c");
      await settle();
      expect(area.length).toBe(1);
      stop();
    });
  });

  it.each([
    ["that loaded data", { k: '{"todos":["one"]}' }],
    ["that found nothing, then saved", {}],
  ])("a remount during an outage keeps saving to the spare storage: a store %s", async (_n, first) => {
    let down = false;
    const server = memory(first as any);
    const spare = memory({});
    const call = (fn: any) => async (...args: any[]) => {
      if (down) throw new Error("503");
      return fn(...args);
    };
    const { getItem, setItem, removeItem } = server.storage as any;
    const api: any = {
      getItem: call(getItem),
      setItem: call(setItem),
      removeItem: call(removeItem),
    };
    const storage = createFallbackStorage([api, spare.storage]);
    const onError = vi.fn();
    const s = store<any>({ todos: [] });
    const leave = await persist(storage, s, { key: "k", onError });
    if (!s.todos.length) s.todos.push("one");
    await settle();
    expect(JSON.parse(server.data.k).todos).toEqual(["one"]);
    leave();
    down = true;
    const stop = await persist(storage, s, { key: "k", onError });
    flush();
    expect(onError).toHaveBeenCalledTimes(1); // the failed read is reported
    s.todos.push("offline");
    await settle();
    expect(JSON.parse(spare.data.k).todos).toEqual(["one", "offline"]);
    stop();
  });

  it.each(["sync", "async"])(
    "%s: a remounted store does not replace a value it could not load or back up",
    async (kind) => {
      const m = memory({ k: '{"todos":["one"]}' });
      const base = {
        ...m.storage,
        setItem: (k: string, v: string) =>
          k.endsWith(".backup") ? boom() : m.storage.setItem(k, v),
      };
      const storage: any = kind === "async" ? asAsync(base as any) : base;
      const onError = vi.fn();
      const options = { key: "k", onError, validate: (v: any) => Array.isArray(v.todos) };
      const s = store<any>({ todos: [] });
      (await persist(storage, s, options as any))();
      const newer = '{"items":["from a newer version"]}';
      m.data.k = newer;
      const stop = await persist(storage, s, options as any);
      s.todos.push("two");
      await settle();
      expect(m.data.k).toBe(newer);
      expect(onError.mock.calls.map((c) => c[1])).toEqual(["load", "save"]);
      stop();
    }
  );

  // A stored value may only disappear if it was loaded, or was backed up.
  it("never loses a stored value in random runs", async () => {
    let seed = 7;
    const rnd = (n: number) =>
      ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
    for (let run = 0; run < 400; run++) {
      const raw = [GOOD, CUT_OFF, "[", '{"todos":["z"]}'][rnd(4)];
      const m = memory({ k: raw });
      const flaky = { ...m.storage };
      const chance = rnd(3);
      flaky.getItem = (k) => (rnd(4) < chance ? boom() : m.storage.getItem(k));
      flaky.setItem = (k, v) =>
        rnd(4) < chance ? boom() : m.storage.setItem(k, v);
      const storage = rnd(2) ? asAsync(flaky) : flaky;
      const o = [{}, { version: 2, migrate: boom }, { validate: () => false }][
        rnd(3)
      ];
      let seen = false;
      for (let tab = 0; tab < 2; tab++) {
        const s = store<any>({ todos: [] });
        const stop = await persist(storage, s, {
          key: "k",
          onError: () => {},
          ...o,
        });
        const first = JSON.parse(raw === CUT_OFF || raw === "[" ? "{}" : raw);
        if (JSON.stringify(json(s).todos) === JSON.stringify(first.todos))
          seen = true;
        for (let i = rnd(3); i > 0; i--) {
          s.todos.push(`w${run}`);
          if (rnd(2)) await settle();
        }
        await settle();
        stop();
        const kept = Object.values(m.data).includes(raw);
        flush();
        expect(kept || seen, `run ${run}: ${JSON.stringify(m.data)}`).toBe(true);
      }
    }
  });
});
