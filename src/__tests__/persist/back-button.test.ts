// A page that comes back through the Back button (back/forward cache) keeps its memory. The next
// page of the tab may have saved since. "pageshow" is the only news about it.
import { IDBFactory, IDBObjectStore, forceCloseDatabase } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, store } from "../../index";
import { clearPersisted, persist } from "../../persist";
import { persist as persistIndexedDB } from "../../persist/indexeddb";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

const g = globalThis as any;
const realIndexedDB = g.indexedDB;
let error: any;
let stops: (() => void)[] = [];
beforeEach(() => {
  g.indexedDB = new IDBFactory();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  g.indexedDB = realIndexedDB;
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  delete (document as any).hidden;
});

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const hidden = (value: boolean) => {
  Object.defineProperty(document, "hidden", { value, configurable: true });
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
};
/** The events of a page that comes back, in the order of Chrome. Or of one that just opened. */
const show = async (persisted = true) => {
  if (persisted) hidden(false);
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
  await wait();
};
const hide = async () => {
  window.dispatchEvent(new Event("pagehide"));
  hidden(true);
  await wait();
};

const idb = {
  put: (text: string) =>
    new Promise<void>((ok, fail) => {
      const r = g.indexedDB.open("jods");
      r.onupgradeneeded = () => r.result.createObjectStore("persist");
      r.onerror = () => fail(r.error);
      r.onsuccess = () => {
        const t = r.result.transaction("persist", "readwrite");
        t.objectStore("persist").put(text, "k");
        t.oncomplete = () => ok(r.result.close());
      };
    }),
  del: () =>
    new Promise<void>((ok, fail) => {
      const r = g.indexedDB.open("jods");
      r.onerror = () => fail(r.error);
      r.onsuccess = () => {
        const t = r.result.transaction("persist", "readwrite");
        t.objectStore("persist").delete("k");
        t.oncomplete = () => ok(r.result.close());
      };
    }),
  get: (key = "k") =>
    new Promise<string | null>((ok, fail) => {
      const r = g.indexedDB.open("jods");
      r.onerror = () => fail(r.error);
      r.onsuccess = () => {
        const q = r.result.transaction("persist").objectStore("persist").get(key);
        q.onsuccess = () => ok((r.result.close(), q.result ?? null));
      };
    }),
};
const web = (name: "localStorage" | "sessionStorage") => ({
  put: async (text: string) => g[name].setItem("k", text),
  del: async () => g[name].removeItem("k"),
  get: async (key = "k") => g[name].getItem(key),
});
const late = {
  getItem: async (k: string) => (await wait(1), localStorage.getItem(k)),
  setItem: async (k: string, v: string) => (await wait(1), localStorage.setItem(k, v)),
  removeItem: async (k: string) => (await wait(1), localStorage.removeItem(k)),
};

type Start = (s: any, o?: object) => (() => void) | Promise<() => void>;
const kinds: [string, Start, typeof idb][] = [
  ["jods/persist/local", (s, o) => persistLocal(s, "k", o), web("localStorage")],
  ["jods/persist/session", (s, o) => persistSession(s, "k", o), web("sessionStorage")],
  ["jods/persist/indexeddb", (s, o) => persistIndexedDB(s, "k", o), idb],
  ["jods/persist", (s, o) => persist(localStorage, s, { key: "k", ...o }), web("localStorage")],
  ["jods/persist, async", (s, o) => persist(late, s, { key: "k", ...o }), web("localStorage")],
];

describe.each(kinds)("%s after the Back button", (name, start, box) => {
  // Without `migrate`, this one loads data of any version as it is
  const full = name.startsWith("jods/persist,") || name === "jods/persist";

  /** A page with this store. */
  const page = async (values: any, o: object = {}) => {
    const s: any = store(values);
    stops.push(await start(s, { debounceMs: 5, ...o }));
    return s;
  };
  /** The next page of the tab: loads, changes something, is gone. */
  const next = async (values: any, change: (s: any) => void, o: object = {}) => {
    const s: any = store(values);
    const stop = await start(s, { debounceMs: 0, ...o });
    change(s);
    await wait();
    stop();
    await wait();
  };
  const stored = async () => JSON.parse((await box.get())!);
  const form = () => ({ name: "", address: "" });

  it("does not start the second look on pagehide with persisted true", async () => {
    const s = await page(form());
    s.name = "Ann";
    await wait();
    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
    hidden(true);
    await wait();
    await box.put('{"name":"Ann","address":"Main Street 1"}');
    await wait(250);
    expect(s.address).toBe("");
  });

  it("clears the second look on pagehide and on stop()", async () => {
    const s = await page(form());
    s.name = "Ann";
    await hide();
    await show();
    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
    hidden(true);
    await wait();
    await box.put('{"name":"Ann","address":"Main Street 1"}');
    await wait(250);
    expect(s.address).toBe("");

    await box.put('{"name":"","address":""}');
    const again = await page(form());
    again.name = "Ann";
    await hide();
    await show();
    stops.pop()!();
    await wait();
    await box.put('{"name":"Ann","address":"Oak Street 2"}');
    await wait(250);
    expect(again.address).toBe("");
  });

  it("looks again when the next page saved just after Back (#517)", async () => {
    const s = await page(form());
    s.name = "Ann";
    await hide();
    await show();
    await box.put('{"name":"Ann","address":"Main Street 1"}');
    await wait(250);
    // local follows other pages through the storage event, which this put does not send
    if (name.endsWith("/local")) expect(s.address).toBe("");
    else expect(s.address).toBe("Main Street 1");
    s.name = "Anna";
    await wait(name.endsWith("/local") ? 30 : 250);
    if (!name.endsWith("/local"))
      expect(await stored()).toEqual({ name: "Anna", address: "Main Street 1" });
  });

  it("shows what the next page saved, and keeps it at the next change", async () => {
    const s = await page(form());
    s.name = "Ann";
    await hide();
    await next(form(), (n) => (n.address = "Main Street 1"));
    expect(s.address).toBe("");
    await show();
    expect(s.address).toBe("Main Street 1");
    s.name = "Anna";
    await wait(name.endsWith("/local") ? 30 : 250);
    expect(await stored()).toEqual({ name: "Anna", address: "Main Street 1" });
  });

  it("also when this page never saved", async () => {
    const s = await page(form());
    await hide();
    await next(form(), (n) => (n.address = "Main Street 1"));
    await show();
    expect(s.address).toBe("Main Street 1");
    s.name = "Ann";
    await wait(name.endsWith("/local") ? 30 : 250);
    expect(await stored()).toEqual({ name: "Ann", address: "Main Street 1" });
  });

  // IndexedDB answers later. What someone types until then is newer than what is stored
  it.each([0, 5])("keeps what is typed right after Back, debounceMs %i", async (debounceMs) => {
    const s = await page(form(), { debounceMs });
    s.name = "Ann";
    await hide();
    await next(form(), (n) => {
      n.name = "Bob";
      n.address = "Main Street 1";
    });
    const shown = show();
    s.name = "Anna";
    await shown;
    await wait(name.endsWith("/local") ? 30 : 250);
    expect({ ...s }).toEqual({ name: "Anna", address: "Main Street 1" });
    expect(await stored()).toEqual({ name: "Anna", address: "Main Street 1" });
  });

  it("follows keys that the next page deleted, and lists", async () => {
    const start = () => ({ list: [1, 2, 3], byId: {} as any, more: "x" });
    const s = await page(start());
    s.byId = { a: { n: 1 }, b: { n: 2 } };
    await hide();
    await next(start(), (n) => {
      delete n.byId.a;
      delete n.more;
      n.list.splice(0, 2);
    });
    await show();
    expect(JSON.parse(JSON.stringify(s))).toEqual({ list: [3], byId: { b: { n: 2 } } });
    expect("more" in s).toBe(false);
  });

  it("calls nobody when nothing changed elsewhere", async () => {
    const day = new Date(0);
    const s = await page({ n: 0, day, not: undefined, deep: { list: [{ a: 1 }], not: undefined } });
    s.n = 1;
    await hide();
    const saved = await box.get();
    const calls = vi.fn();
    s.subscribe(calls, { skipInitialCall: true });
    await show();
    await show();
    expect(calls).not.toHaveBeenCalled();
    expect(await box.get()).toBe(saved);

    // Only `n` changed there, so all the rest stays as it is
    const { deep } = s;
    await box.put(saved!.replace('"n":1', '"n":2'));
    await show();
    expect(s.n).toBe(2);
    expect(s.day).toBe(day);
    expect(s.deep).toBe(deep);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("keeps a change that was waiting when the page went away", async () => {
    const s = await page({ ...form(), note: "" }, { debounceMs: 60_000 });
    s.name = "Ann";
    await hide();
    s.note = "waits"; // written after the events, for example by another listener
    await next({ ...form(), note: "" }, (n) => (n.address = "Main Street 1"));
    await show();
    // session saves the waiting change first, so what the next page saved is gone, as in 4.9.0
    const address = name === "jods/persist/session" ? "" : "Main Street 1";
    const all = { name: "Ann", address, note: "waits" };
    expect(s).toMatchObject(all);
    await hide();
    expect(await stored()).toEqual(all);
  });

  it("keeps a change that could not be saved", async () => {
    const s = await page(form());
    s.name = "Ann";
    await wait();
    const put = box === idb ? vi.spyOn(IDBObjectStore.prototype as any, "put") : vi.spyOn(Storage.prototype, "setItem");
    put.mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    s.name = "Anna";
    await hide();
    await show();
    expect(s.name).toBe("Anna");
    put.mockRestore();
    await next(form(), (n) => (n.address = "Main Street 1"));
    await show();
    expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  });

  it("two stores with one key on a page: the later change is stored", async () => {
    const a = await page(form());
    const b = await page(form());
    a.name = "Ann";
    await wait();
    b.name = "Ben";
    await wait();
    expect((await stored()).name).toBe("Ben");
    expect(b.name).toBe("Ben");
  });

  it("does not save only because it took something: the next page may still be saving", async () => {
    const s = await page({ own: 0, ...form() });
    s.own = 1;
    await hide();
    await box.put('{"name":"Ann"}');
    await show();
    expect(s.name).toBe("Ann");
    await box.put('{"name":"Ann","address":"Main Street 1"}'); // came later
    await hide();
    expect(await stored()).toEqual({ name: "Ann", address: "Main Street 1" });
  });

  it("a timer that is due while the page looks does not save old values", async () => {
    const s = await page({ note: "", ...form() });
    s.name = "Ann";
    await wait();
    await hide();
    await box.put('{"note":"","name":"Ann","address":"Main Street 1"}');
    s.note = "waits";
    const back = show();
    for (const end = Date.now() + 20; Date.now() < end; ); // now its timer is due
    await back;
    await wait(name.endsWith("/local") || name.endsWith("/session") ? 30 : 250);
    // session saves first, as in 4.9.0
    const address = name === "jods/persist/session" ? "" : "Main Street 1";
    const all = { note: "waits", name: "Ann", address };
    expect(s).toMatchObject(all);
    expect(await stored()).toMatchObject(all);
  });

  it("nothing runs after stop()", async () => {
    const s = await page(form(), { debounceMs: 20 });
    s.name = "Ann";
    stops.pop()!();
    await wait(10);
    await box.put('{"name":"Ben"}');
    await wait(50);
    expect(s.name).toBe("Ann");
    expect(await stored()).toEqual({ name: "Ben" });
  });

  it("leaves keys alone that were never stored, or are not saved", async () => {
    const s = await page({ name: "", own: "o", secret: "s" }, { exclude: ["secret"] });
    await hide();
    await next({ name: "" }, (n) => (n.name = "Ann"));
    await show();
    expect(JSON.parse(JSON.stringify(s))).toEqual({ name: "Ann", own: "o", secret: "s" });
  });

  it("works with a computed that throws", async () => {
    const s: any = await page({
      ...form(),
      bad: computed(() => {
        if (s?.name) throw new Error("not now");
        return 1;
      }),
    });
    await hide();
    await box.put('{"name":"Ann","address":"Main Street 1"}');
    await show();
    expect([s.name, s.address]).toEqual(["Ann", "Main Street 1"]);
  });

  it("does not look after stop(), and stop() removes the listener", async () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const s = await page(form());
    s.name = "Ann";
    await wait();
    stops.pop()!();
    await wait();
    await next(form(), (n) => (n.name = "Ben"));
    await show();
    expect(s.name).toBe("Ann");
    for (const [type, fn] of add.mock.calls) if (type === "pageshow") expect(remove).toHaveBeenCalledWith(type, fn);
  });

  it("says nothing about an empty text", async () => {
    await box.put("");
    const s = await page(form());
    await show(false);
    s.name = "Ann";
    await wait();
    expect(await stored()).toEqual({ name: "Ann", address: "" });
    expect(error).not.toHaveBeenCalled();
  });

  it('a page that opens also gets "pageshow": damaged data is reported once', async () => {
    await box.put("{damaged");
    const onError = vi.fn();
    const s = await page(form(), { onError });
    await show(false);
    if (!name.endsWith("/local")) expect(onError).toHaveBeenCalledTimes(1);
    s.name = "Ann";
    await wait();
    expect(await box.get("k.backup")).toBe("{damaged");
  });

  it.skipIf(full)("without `migrate`, data of another version leaves no backup", async () => {
    await box.put('{"name":"old","version":1}');
    const s = await page(form(), { version: 2 });
    await show(false);
    expect(s.name).toBe("");
    s.name = "Ann";
    await wait();
    expect(await stored()).toEqual({ name: "Ann", address: "", version: 2 });
    expect(await box.get("k.backup")).toBe(null);
  });

  it.skipIf(full)("data of a newer version is not loaded into an older page, but backed up", async () => {
    const migrate = vi.fn();
    const s = await page(form(), { version: 1, migrate });
    s.name = "Ann";
    await hide();
    await box.put('{"names":["Ann"],"version":2}');
    await show();
    expect(migrate).not.toHaveBeenCalled();
    s.name = "Anna";
    await wait(name.endsWith("/local") ? 30 : 250);
    expect(await stored()).toEqual({ name: "Anna", address: "", version: 1 });
    expect(await box.get("k.backup")).toBe('{"names":["Ann"],"version":2}');
  });
});

it("jods/persist/session keeps a late save when someone types during the second look", async () => {
  const s: any = store({ name: "", address: "" });
  stops.push(persistSession(s, "k", { debounceMs: 5 }));
  s.name = "Ann";
  await hide();
  await show();
  sessionStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  await wait(250);
  expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  expect(JSON.parse(sessionStorage.getItem("k")!)).toEqual({
    name: "Anna",
    address: "Main Street 1",
  });
});

/** Leave during the 200 ms look, after a late save and a held write. */
const leaveDuringLook = async (how: "pagehide" | "hidden" | "stop") => {
  const s: any = store({ name: "", address: "" });
  const stop = persistSession(s, "k", { debounceMs: 5 });
  if (how != "stop") stops.push(stop);
  s.name = "Ann";
  await hide();
  await show();
  sessionStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  if (how == "pagehide") window.dispatchEvent(new Event("pagehide"));
  else if (how == "hidden") hidden(true);
  else stop();
  await wait();
  return s;
};

it.each(["pagehide", "hidden", "stop"] as const)(
  "jods/persist/session loads a late save before %s during the second look",
  async (how) => {
    const s = await leaveDuringLook(how);
    expect(JSON.parse(sessionStorage.getItem("k")!)).toEqual({
      name: "Anna",
      address: "Main Street 1",
    });
    if (how != "stop") expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  }
);

it("jods/persist/session keeps a later edit when the same key changed during the second look", async () => {
  const s: any = store({ name: "", address: "" });
  stops.push(persistSession(s, "k", { debounceMs: 5 }));
  s.name = "Ann";
  await hide();
  await show();
  sessionStorage.setItem("k", '{"name":"Bob","address":"Main Street 1"}');
  s.name = "Anna";
  await wait(250);
  expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  expect(JSON.parse(sessionStorage.getItem("k")!)).toEqual({
    name: "Anna",
    address: "Main Street 1",
  });
});

it.each([
  ["jods/persist/indexeddb", (s: any, o: object) => persistIndexedDB(s, "k", o), idb],
  ["jods/persist", (s: any, o: object) => persist(localStorage, s, { key: "k", ...o }), web("localStorage")],
  ["jods/persist, async", (s: any, o: object) => persist(late, s, { key: "k", ...o }), web("localStorage")],
] as const)("%s keeps a late save when someone types during the second look", async (_name, start, box) => {
  const s: any = store({ name: "", address: "" });
  stops.push(await start(s, { debounceMs: 5 }));
  s.name = "Ann";
  await hide();
  await show();
  await box.put('{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  await wait(250);
  expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  expect(JSON.parse((await box.get())!)).toMatchObject({
    name: "Anna",
    address: "Main Street 1",
  });
});

it("jods/persist/indexeddb saves again after someone cleared the site data", async () => {
  const open = vi.spyOn(IDBFactory.prototype, "open");
  const s: any = store({ n: 0 });
  stops.push(await persistIndexedDB(s, "k", { debounceMs: 0 }));
  s.n = 1;
  await wait();
  const db = (open.mock.results[0].value as any).result;
  g.indexedDB = new IDBFactory(); // empty
  forceCloseDatabase(db); // the browser closes it: "close"
  s.n = 2;
  await wait();
  s.n = 3;
  await wait();
  expect(error).not.toHaveBeenCalled();
});

it("jods/persist with a slow storage keeps a change made right after Back", async () => {
  localStorage.setItem("k", '{"name":"Ann","address":""}');
  let ms = 0;
  const slow = {
    getItem: async (k: string) => {
      const text = localStorage.getItem(k);
      await wait(ms);
      return text;
    },
    setItem: async (k: string, v: string) => localStorage.setItem(k, v),
  };
  const s: any = store({ name: "", address: "" });
  stops.push(await persist(slow, s, { key: "k", debounceMs: 1 }));
  await wait();
  ms = 60;
  const back = show();
  s.name = "Anna"; // saved before the storage has answered
  await back;
  await wait(250);
  expect(s.name).toBe("Anna");
  expect(JSON.parse(localStorage.getItem("k")!).name).toBe("Anna");
});

it("jods/persist with a slow storage saves what it took, when it saved old values meanwhile", async () => {
  let text = '{"name":"Ann","address":"","note":""}';
  let ms = 0;
  const slow = {
    getItem: async () => {
      const now = text;
      await wait(ms);
      return now;
    },
    setItem: async (_: string, v: string) => void (text = v),
  };
  const s: any = store({ name: "", address: "", note: "" });
  stops.push(await persist(slow, s, { key: "k", debounceMs: 20 }));
  await wait();
  s.note = "waits";
  text = '{"name":"Ann","address":"Main Street 1","note":""}'; // by the next page
  ms = 60;
  await show();
  await wait(250);
  const all = { name: "Ann", address: "Main Street 1", note: "waits" };
  expect(s).toMatchObject(all);
  expect(JSON.parse(text)).toMatchObject(all);
});

it("jods/persist with a slow storage adds an item once, when the read already has it", async () => {
  let text = '{"list":[],"note":""}';
  let ms = 0;
  const slow = {
    getItem: async () => {
      await wait(ms);
      return text;
    },
    setItem: async (_: string, v: string) => void (text = v),
  };
  const s: any = store({ list: [] as number[], note: "" });
  stops.push(await persist(slow, s, { key: "k", debounceMs: 1 }));
  await wait();
  ms = 60;
  const back = show();
  s.list.push(7);
  await back;
  await wait(250);
  expect(s.list).toEqual([7]);
  expect(JSON.parse(text).list).toEqual([7]);
});

it("jods/persist with several stores: each gets its own keys", async () => {
  const make = () => [store({ a: 0, gone: 1 } as any), store({ b: 0, list: [1] } as any)] as any[];
  const [one, two] = make();
  stops.push(persist(localStorage, [one, two], { key: "k", debounceMs: 60_000 }) as () => void);
  one.a = 1;
  await hide();
  two.list.push(9); // waits
  const [a, b] = make();
  const stop = persist(localStorage, [a, b], { key: "k", debounceMs: 0 }) as () => void;
  delete a.gone;
  b.b = 2;
  await wait();
  stop();
  await show();
  expect(JSON.parse(JSON.stringify([one, two]))).toEqual([{ a: 1 }, { b: 2, list: [1, 9] }]);
});

const lateBox = {
  idb,
  full: web("localStorage"),
};
const lateStart = {
  idb: (s: any, o: object) => persistIndexedDB(s, "k", o),
  full: (s: any, o: object) => persist(localStorage, s, { key: "k", ...o }),
  async: (s: any, o: object) => persist(late, s, { key: "k", ...o }),
} as const;

/** Back, then a late save from the next page, then a local edit still inside the 200 ms look. */
const duringLook = async (
  kind: keyof typeof lateStart,
  o: object = { debounceMs: 5 }
) => {
  const s: any = store({ name: "", address: "" });
  const stop = await lateStart[kind](s, o);
  s.name = "Ann";
  await hide();
  await show();
  const box = kind == "idb" ? lateBox.idb : lateBox.full;
  await box.put('{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  return { s, stop, box };
};

it.each([
  ["idb", "pagehide"],
  ["idb", "hidden"],
  ["idb", "stop"],
  ["full", "pagehide"],
  ["full", "hidden"],
  ["full", "stop"],
  ["async", "pagehide"],
  ["async", "hidden"],
  ["async", "stop"],
] as const)("%s loads a late save before %s during the second look", async (kind, how) => {
  const { s, stop, box } = await duringLook(kind);
  if (how == "pagehide") window.dispatchEvent(new Event("pagehide"));
  else if (how == "hidden") hidden(true);
  else stop();
  if (how != "stop") stops.push(stop);
  await wait(40);
  expect(JSON.parse((await box.get())!)).toMatchObject({
    name: "Anna",
    address: "Main Street 1",
  });
  if (how != "stop") expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
});

it("async stop() during the second look, then a clear, removes the save timer and leave listeners", async () => {
  const s: any = store({ name: "", address: "" });
  const stop = (await lateStart.async(s, { debounceMs: 80 })) as () => void;
  s.name = "Ann";
  await hide();
  await show();
  localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const calls = (spy: { mock: { calls: any[][] } }, type: string) =>
    spy.mock.calls.filter(([name]) => name === type).length;
  const set = vi.spyOn(globalThis, "setTimeout");
  s.name = "Anna";
  const saveTimer = set.mock.results.at(-1)?.value;
  const clear = vi.spyOn(globalThis, "clearTimeout");
  stop();
  await clearPersisted(late, "k");
  await wait(30);
  expect(saveTimer).toBeTruthy();
  expect(clear).toHaveBeenCalledWith(saveTimer);
  expect(calls(remove, "pagehide")).toBeGreaterThanOrEqual(calls(add, "pagehide"));
  expect(calls(remove, "visibilitychange")).toBeGreaterThanOrEqual(calls(add, "visibilitychange"));
  expect(localStorage.getItem("k")).toBeFalsy();
});

it("async clear after the second read started keeps the clear, saves a pending write once, and removes the timer and leave listeners", async () => {
  const waits: Array<() => void> = [];
  let hold = false;
  const gated = {
    getItem: async (k: string) => {
      const value = localStorage.getItem(k);
      if (hold && k === "k") await new Promise<void>((resolve) => waits.push(resolve));
      return value;
    },
    setItem: async (k: string, v: string) => localStorage.setItem(k, v),
    removeItem: async (k: string) => localStorage.removeItem(k),
  };
  const release = async () => {
    await wait(0);
    waits.shift()?.();
    await wait(0);
  };
  const run = async (clear: boolean) => {
    localStorage.clear();
    const s: any = store({ name: "", address: "" });
    const stop = (await persist(gated, s, { key: "k", debounceMs: 80 })) as () => void;
    s.name = "Ann";
    await hide();
    await show();
    localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
    const held = new Set<string>();
    const add = window.addEventListener.bind(window);
    const drop = window.removeEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation((type, fn, opt) => {
      if (type === "pagehide" || type === "visibilitychange") held.add(type);
      return add(type, fn as any, opt as any);
    });
    vi.spyOn(window, "removeEventListener").mockImplementation((type, fn, opt) => {
      if (type === "pagehide" || type === "visibilitychange") held.delete(type);
      return drop(type, fn as any, opt as any);
    });
    const set = vi.spyOn(globalThis, "setTimeout");
    s.name = "Anna";
    const saveTimer = set.mock.results.at(-1)?.value;
    const cleared = vi.spyOn(globalThis, "clearTimeout");
    const put = vi.spyOn(gated, "setItem");
    hold = true;
    stop();
    await release(); // the look read started, then finished, so the second read can start
    expect(waits.length).toBe(1);
    if (clear) await clearPersisted(gated, "k");
    hold = false; // the read already in flight still returns the value from before the clear
    await release();
    await wait(20);
    expect(saveTimer).toBeTruthy();
    expect(cleared).toHaveBeenCalledWith(saveTimer);
    expect([...held]).toEqual([]);
    if (clear) {
      expect(put).not.toHaveBeenCalled();
      expect(localStorage.getItem("k")).toBeFalsy();
    } else {
      expect(put).toHaveBeenCalledTimes(1);
      expect(JSON.parse(localStorage.getItem("k")!)).toMatchObject({ name: "Anna" });
    }
    vi.restoreAllMocks();
  };

  await run(true);
  await run(false);
});

it("async clear after an idle persist on the same key stops does not restore the first save", async () => {
  const slow = {
    getItem: async (k: string) => (await wait(1), localStorage.getItem(k)),
    setItem: async (k: string, v: string) => (await wait(1), localStorage.setItem(k, v)),
    removeItem: async (k: string) => (await wait(5), localStorage.removeItem(k)),
  };
  const a: any = store({ name: "", address: "" });
  const stopA = (await persist(slow, a, { key: "k", debounceMs: 80 })) as () => void;
  const b: any = store({ name: "", address: "" });
  const stopB = (await persist(slow, b, { key: "k", debounceMs: 80 })) as () => void;
  a.name = "Ann";
  await hide();
  await show();
  localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  a.name = "Anna";
  stopA();
  stopB();
  await clearPersisted(slow, "k");
  expect(localStorage.getItem("k")).toBeFalsy();
  await wait(30);
  expect(localStorage.getItem("k")).toBeFalsy();
});

it("async clear after a remount stops does not restore the save from before the remount", async () => {
  const slow = {
    getItem: async (k: string) => (await wait(1), localStorage.getItem(k)),
    setItem: async (k: string, v: string) => (await wait(1), localStorage.setItem(k, v)),
    removeItem: async (k: string) => (await wait(5), localStorage.removeItem(k)),
  };
  const a: any = store({ name: "", address: "" });
  const stopA = (await persist(slow, a, { key: "k", debounceMs: 80 })) as () => void;
  a.name = "Ann";
  await hide();
  await show();
  localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  a.name = "Anna";
  stopA();
  const b: any = store({ name: "", address: "" });
  const stopB = (await persist(slow, b, { key: "k", debounceMs: 80 })) as () => void;
  stopB();
  await clearPersisted(slow, "k");
  expect(localStorage.getItem("k")).toBeFalsy();
  await wait(30);
  expect(localStorage.getItem("k")).toBeFalsy();
});

it("async clear with a slow remove does not restore the cleared value", async () => {
  const slow = {
    getItem: async (k: string) => (await wait(1), localStorage.getItem(k)),
    setItem: async (k: string, v: string) => (await wait(1), localStorage.setItem(k, v)),
    removeItem: async (k: string) => (await wait(5), localStorage.removeItem(k)),
  };
  const s: any = store({ name: "", address: "" });
  const stop = (await persist(slow, s, { key: "k", debounceMs: 80 })) as () => void;
  s.name = "Ann";
  await hide();
  await show();
  localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  stop();
  await clearPersisted(slow, "k");
  expect(localStorage.getItem("k")).toBeFalsy();
  await wait(30);
  expect(localStorage.getItem("k")).toBeFalsy();
});

it.each(["full", "async"] as const)(
  "%s stop() twice during the second look saves once and calls onSave once",
  async (kind) => {
    const onSave = vi.fn();
    const s: any = store({ name: "", address: "" });
    const stop = (await lateStart[kind](s, { debounceMs: 80, onSave })) as () => void;
    s.name = "Ann";
    await hide();
    await show();
    localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
    const put = vi.spyOn(kind == "async" ? late : Storage.prototype, "setItem");
    s.name = "Anna";
    onSave.mockClear();
    stop();
    stop();
    await wait(40);
    expect(put.mock.calls.filter(([key]) => key === "k")).toHaveLength(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("k")!)).toMatchObject({ name: "Anna" });
  }
);

it.each(["full", "async", "idb"] as const)(
  "%s stop() during the second look, then a clear, stays cleared",
  async (kind) => {
    const { stop, box } = await duringLook(kind);
    stop();
    if (kind == "idb") await idb.del();
    else if (kind == "async") await clearPersisted(late, "k");
    else clearPersisted(localStorage, "k");
    await wait(40);
    expect(await box.get()).toBeFalsy();
  }
);

it.each([
  ["full", "pagehide"],
  ["full", "hidden"],
  ["full", "stop"],
  ["async", "pagehide"],
  ["async", "hidden"],
  ["async", "stop"],
] as const)(
  "%s %s during the second look with nothing typed does not save again",
  async (kind, how) => {
    const s: any = store({ name: "", address: "" });
    const stop = (await lateStart[kind](s, { debounceMs: 5 })) as () => void;
    if (how != "stop") stops.push(stop);
    s.name = "Ann";
    await hide();
    await show();
    localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
    const put = vi.spyOn(kind == "async" ? late : localStorage, "setItem");
    if (how == "pagehide") window.dispatchEvent(new Event("pagehide"));
    else if (how == "hidden") hidden(true);
    else stop();
    await wait(40);
    expect(put).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("k")!)).toEqual({
      name: "Ann",
      address: "Main Street 1",
    });
  }
);

it("jods/persist with async storage reports a quota error once on pagehide during the second look", async () => {
  const onError = vi.fn();
  const { stop } = await duringLook("async", { debounceMs: 5, onError });
  stops.push(stop);
  const put = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  window.dispatchEvent(new Event("pagehide"));
  await wait(40);
  put.mockRestore();
  expect(onError).toHaveBeenCalledTimes(1);
});

it.each([
  ["idb", "pagehide"],
  ["idb", "hidden"],
  ["idb", "stop"],
  ["idb", "timer"],
  ["full", "pagehide"],
  ["full", "hidden"],
  ["full", "stop"],
  ["async", "pagehide"],
  ["async", "hidden"],
  ["async", "stop"],
] as const)(
  "%s keeps a later edit when the same key changed during the second look, then %s",
  async (kind, how) => {
    const s: any = store({ name: "", address: "" });
    const stop = await lateStart[kind](s, { debounceMs: 5 });
    s.name = "Ann";
    await hide();
    await show();
    const box = kind == "idb" ? lateBox.idb : lateBox.full;
    await box.put('{"name":"Bob","address":"Main Street 1"}');
    s.name = "Anna";
    if (how == "pagehide") window.dispatchEvent(new Event("pagehide"));
    else if (how == "hidden") hidden(true);
    else if (how == "stop") stop();
    if (how != "stop") stops.push(stop);
    await wait(how == "timer" ? 250 : 40);
    expect(JSON.parse((await box.get())!)).toMatchObject({
      name: "Anna",
      address: "Main Street 1",
    });
    if (how != "stop") expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  }
);

it.each(["full", "async"] as const)(
  "%s pagehide during the second look with nothing typed still saves a later edit",
  async (kind) => {
    const s: any = store({ name: "", address: "" });
    const stop = (await lateStart[kind](s, { debounceMs: 5 })) as () => void;
    stops.push(stop);
    s.name = "Ann";
    await hide();
    await show();
    localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
    window.dispatchEvent(new Event("pagehide"));
    await wait(40);
    s.name = "AfterPagehide";
    await wait(40);
    expect(JSON.parse(localStorage.getItem("k")!)).toMatchObject({ name: "AfterPagehide" });
  }
);

it.each(["full", "async", "idb"] as const)(
  "%s stop() during the second look on empty storage keeps the first save",
  async (kind) => {
    const s: any = store({ name: "", address: "" });
    const stop = await lateStart[kind](s, { debounceMs: 50 });
    await hide();
    await show();
    s.name = "Ann";
    stop();
    await wait(40);
    const box = kind == "idb" ? lateBox.idb : lateBox.full;
    expect(JSON.parse((await box.get())!)).toMatchObject({ name: "Ann" });
  }
);

it.each(["pagehide", "hidden"] as const)(
  "idb %s then stop() during the second look keeps the late save",
  async (how) => {
    const { s, stop, box } = await duringLook("idb");
    if (how == "pagehide") window.dispatchEvent(new Event("pagehide"));
    else hidden(true);
    stop();
    await wait(40);
    expect(JSON.parse((await box.get())!)).toMatchObject({
      name: "Anna",
      address: "Main Street 1",
    });
    expect(s.name).toBe("Anna");
  }
);

it("session stop() during the second look clears the look timer", async () => {
  const s: any = store({ name: "", address: "" });
  const stop = persistSession(s, "k", { debounceMs: 5 }) as () => void;
  s.name = "Ann";
  await hide();
  let lookTimer: any;
  const start = globalThis.setTimeout.bind(globalThis);
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: any, ms?: any, ...args: any[]) => {
    const id = start(fn, ms, ...args);
    if (ms == 200) lookTimer = id;
    return id;
  }) as typeof setTimeout);
  await show();
  const clear = vi.spyOn(globalThis, "clearTimeout");
  stop();
  expect(lookTimer).toBeTruthy();
  expect(clear).toHaveBeenCalledWith(lookTimer);
});

it.each(["full", "async"] as const)(
  "%s hidden during the second look does not look again at 200 ms",
  async (kind) => {
    const s: any = store({ name: "", address: "" });
    const stop = (await lateStart[kind](s, { debounceMs: 5 })) as () => void;
    stops.push(stop);
    s.name = "Ann";
    await hide();
    await show();
    localStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
    hidden(true);
    await wait(40);
    localStorage.setItem("k", '{"name":"Later","address":"Oak"}');
    await wait(250);
    expect(s).toMatchObject({ name: "Ann", address: "Main Street 1" });
  }
);
