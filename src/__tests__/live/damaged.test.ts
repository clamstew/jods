// #748: damaged saved JSON must be backed up, and a damaged storage event must not throw.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, json, store } from "../../index";
import { persist } from "../../live";
import { closeAll, device, open } from "../helpers/device";

const key = "app";
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

const liveLines = (d: ReturnType<typeof device>) => [...d.data.entries()].filter(([name]) => name.includes("/" + key));

describe("damaged saved JSON (#748)", () => {
  it.each([
    ['{"cards":[{"title":"A"}', "truncated"],
    ["", "empty"],
    ["null", "null"],
    ["[]", "array"],
    ["1", "number"],
    ['"x"', "string"],
    ["true", "boolean"],
    ['{"ops":[{}]}', "bad ops"],
    ['{"done":123}', "done is not a list"],
    ["{}", "empty object"],
    ['{"all":1,"ops":0}', "ops is not a list"],
    ['{"ops":"no"}', "ops is text"],
    ['{"ops":[1]}', "ops holds junk"],
    ['{"of":123}', "of is not text"],
    ['{"at":"bad"}', "at is not a number"],
    ['{"ops":[["x","a",["n"],1]]}', "op time is not a number"],
  ])("backs up %s (%s) and does not overwrite it on load", (raw) => {
    const d = device();
    d.data.set("jods:abc/" + key, raw);
    const errors: unknown[] = [];
    const t = d.tab(), s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage, (e) => errors.push(e));
    expect(json(s)).toEqual({ n: 1 });
    expect(d.data.get(key + ".backup")).toBe(raw);
    expect(d.data.get("jods:abc/" + key)).toBe(raw); // still there until the user changes something
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toBeInstanceOf(Error);
    s.n = 2;
    flush();
    stop();
    expect(d.data.get(key + ".backup")).toBe(raw);
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 2 });
    stopAgain();
  });

  it("keeps a readable line, backs up the damaged one, and does not throw on a damaged storage event", () => {
    const d = device(), a = open(d, { n: 1 }, key), b = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const [name] = liveLines(d)[0];
    d.data.set(name, "{bad");
    const ev = new StorageEvent("storage", { key: name, newValue: "{bad" });
    Object.defineProperty(ev, "storageArea", { value: b.storage });
    expect(() => window.dispatchEvent(ev)).not.toThrow();
    flush();
    expect(d.data.get(key + ".backup")).toBe("{bad");
    expect(b.s.n).toBe(4);
  });

  it("does not throw when a storage event has done that is not a list", () => {
    const d = device(), a = open(d, { n: 1 }, key), b = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const [name] = liveLines(d)[0];
    const raw = '{"done":123}';
    d.data.set(name, raw);
    const ev = new StorageEvent("storage", { key: name, newValue: raw });
    Object.defineProperty(ev, "storageArea", { value: b.storage });
    const seen = vi.fn();
    window.addEventListener("error", seen);
    window.dispatchEvent(ev);
    window.removeEventListener("error", seen);
    expect(seen).not.toHaveBeenCalled();
    flush();
    expect(d.data.get(key + ".backup")).toBe(raw);
    expect(b.s.n).toBe(4);
  });

  it("backs up a storage event whose ops cannot be applied, and does not throw", () => {
    const d = device(), a = open(d, { n: 1 }, key), b = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const [name] = liveLines(d)[0];
    const raw = '{"all":1,"ops":0}';
    d.data.set(name, raw);
    const ev = new StorageEvent("storage", { key: name, newValue: raw });
    Object.defineProperty(ev, "storageArea", { value: b.storage });
    const seen = vi.fn();
    window.addEventListener("error", seen);
    window.dispatchEvent(ev);
    window.removeEventListener("error", seen);
    expect(seen).not.toHaveBeenCalled();
    flush();
    expect(d.data.get(key + ".backup")).toBe(raw);
    expect(b.s.n).toBe(4);
  });

  it("reports a failed backup write and keeps the damaged line on the next save", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab(), set = t.storage.setItem.bind(t.storage);
    t.storage.setItem = (name: string, value: string) => {
      if (name === key + ".backup") throw Error("quota");
      set(name, value);
    };
    const errors: unknown[] = [];
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage, (e) => errors.push(e));
    expect(errors.some((e) => e instanceof Error && /quota|backup/i.test(e.message))).toBe(true);
    s.n = 2;
    flush();
    expect(d.data.get("jods:abc/" + key)).toBe("{bad");
    expect(d.data.get(key + ".backup")).toBeUndefined();
    stop();
  });

  it.each(["{bad", '{"all":1,"ops":0}'])("backs up a damaged storage event %s before the next save", (raw) => {
    const d = device(), a = open(d, { n: 1 }, key), b = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const [name] = liveLines(d)[0];
    d.data.set(name, raw);
    const ev = new StorageEvent("storage", { key: name, newValue: raw });
    Object.defineProperty(ev, "storageArea", { value: b.storage });
    window.dispatchEvent(ev);
    expect(d.data.get(key + ".backup")).toBe(raw);
    b.s.n = 5;
    flush();
    expect(d.data.get(key + ".backup")).toBe(raw);
    expect(liveLines(d).map(([, value]) => value)).not.toContain(raw);
    const again: any = store({ n: 1 });
    const stop = persist(again, key, b.storage);
    expect(json(again)).toEqual({ n: 5 });
    stop();
  });

  it("keeps loading later lines when reading the backup key throws", () => {
    const d = device(), a = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    a.stop();
    d.data.set("jods:000/" + key, "{bad");
    const t = d.tab(), get = t.storage.getItem.bind(t.storage);
    t.storage.getItem = (name: string) => {
      if (name === key + ".backup") throw Error("blocked");
      return get(name);
    };
    const errors: unknown[] = [];
    const s: any = store({ n: 1 });
    expect(() => persist(s, key, t.storage, (e) => errors.push(e))).not.toThrow();
    expect(json(s)).toEqual({ n: 4 });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e instanceof Error)).toBe(true);
  });

  it("does not throw from a storage event when reading the backup key throws", () => {
    const d = device(), a = open(d, { n: 1 }, key), b = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const [name] = liveLines(d)[0];
    d.data.set(name, "{bad");
    const get = b.storage.getItem.bind(b.storage);
    b.storage.getItem = (keyName: string) => {
      if (keyName === key + ".backup") throw Error("blocked");
      return get(keyName);
    };
    const ev = new StorageEvent("storage", { key: name, newValue: "{bad" });
    Object.defineProperty(ev, "storageArea", { value: b.storage });
    const seen = vi.fn();
    window.addEventListener("error", seen);
    expect(() => window.dispatchEvent(ev)).not.toThrow();
    window.removeEventListener("error", seen);
    expect(seen).not.toHaveBeenCalled();
    expect(b.s.n).toBe(4);
  });

  it("still loads a later line when onError throws", () => {
    const d = device(), a = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.data.set("jods:0/" + key, '{"done":123}');
    const t = d.tab(), s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage, () => {
      throw Error("onError");
    });
    expect(json(s)).toEqual({ n: 4 });
    expect(d.data.get(key + ".backup")).toBe('{"done":123}');
    expect(d.data.get("jods:0/" + key)).toBe('{"done":123}');
    stop();
  });
});
