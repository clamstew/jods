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

  const failBackup = (storage: Storage) => {
    const set = storage.setItem.bind(storage);
    storage.setItem = (name: string, value: string) => {
      if (name === key + ".backup") throw Error("quota");
      set(name, value);
    };
    return () => {
      storage.setItem = set;
    };
  };

  it("still saves later edits after a failed backup when storage is cleared", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    t.storage.clear();
    s.n = 3;
    flush();
    stop();
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 3 });
    stopAgain();
  });

  it("still saves later edits after a failed backup when a delta write fails", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    const set = t.storage.setItem.bind(t.storage);
    let fail = 1;
    t.storage.setItem = (name: string, value: string) => {
      if (fail && name.startsWith("jods:")) {
        fail = 0;
        throw Error("quota");
      }
      set(name, value);
    };
    s.n = 2;
    flush();
    stop();
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 2 });
    stopAgain();
  });

  it("still saves later edits after a failed backup when the first key is missing", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    d.data.delete("jods:abc/" + key);
    s.n = 2;
    flush();
    stop();
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 2 });
    stopAgain();
  });

  it("compacts after 110 edits even when the backup write failed", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    for (let i = 0; i < 110; i++) {
      s.n = i;
      flush();
    }
    expect(liveLines(d).length).toBeLessThan(20);
    expect(d.data.get("jods:abc/" + key)).toBe("{bad");
    stop();
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 109 });
    stopAgain();
  });

  it("compacts again after a later backup write succeeds", () => {
    const d = device(), a = open(d, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d.hear();
    const allow = failBackup(a.storage);
    const [name] = liveLines(d)[0];
    d.data.set(name, "{bad");
    const ev = new StorageEvent("storage", { key: name, newValue: "{bad" });
    Object.defineProperty(ev, "storageArea", { value: a.storage });
    window.dispatchEvent(ev);
    allow();
    d.data.set("jods:zzz/" + key, "{also");
    const later = new StorageEvent("storage", { key: "jods:zzz/" + key, newValue: "{also" });
    Object.defineProperty(later, "storageArea", { value: a.storage });
    window.dispatchEvent(later);
    expect(d.data.get(key + ".backup")).toBe("{also");
    for (let i = 0; i < 110; i++) {
      a.s.n = i;
      flush();
    }
    expect(liveLines(d).length).toBeLessThan(20);
    expect(d.data.get("jods:zzz/" + key)).toBeUndefined();
    expect(liveLines(d).map(([, value]) => value)).not.toContain("{also");
  });

  it("drops a later damaged line on the next save when its backup write works", () => {
    const d = device();
    d.data.set("jods:abc/" + key, "{bad");
    const t = d.tab(), s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    d.data.set("jods:zzz/" + key, "{also");
    const ev = new StorageEvent("storage", { key: "jods:zzz/" + key, newValue: "{also" });
    Object.defineProperty(ev, "storageArea", { value: t.storage });
    window.dispatchEvent(ev);
    expect(d.data.get(key + ".backup")).toBe("{bad");
    s.n = 2;
    flush();
    expect(d.data.get("jods:zzz/" + key)).toBeUndefined();
    stop();
    const errors: unknown[] = [];
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage, (e) => errors.push(e));
    expect(json(again)).toEqual({ n: 2 });
    expect(errors).toEqual([]);
    stopAgain();
  });

  it("does not rewrite everything on each edit when kept lines already pass 99 keys", () => {
    const d = device();
    for (let i = 0; i < 100; i++) d.data.set("jods:" + i.toString(36).padStart(3, "0") + "/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    s.n = 2;
    flush();
    s.n = 3;
    flush();
    const written = liveLines(d).map(([, value]) => value);
    expect(written.some((value) => !value.includes('"all":1') && value !== "{bad")).toBe(true);
    expect(liveLines(d).length).toBe(102);
    stop();
  });

  it("forgets a kept key after that line is deleted or overwritten", () => {
    const d = device();
    for (let i = 0; i < 100; i++) d.data.set("jods:" + i.toString(36).padStart(3, "0") + "/" + key, "{bad");
    const t = d.tab();
    failBackup(t.storage);
    const s: any = store({ n: 1 });
    const stop = persist(s, key, t.storage);
    for (const [name] of liveLines(d)) {
      d.data.delete(name);
      const gone = new StorageEvent("storage", { key: name, newValue: null });
      Object.defineProperty(gone, "storageArea", { value: t.storage });
      window.dispatchEvent(gone);
    }
    for (let i = 0; i < 110; i++) {
      s.n = i;
      flush();
    }
    expect(liveLines(d).length).toBeLessThan(20);
    stop();
    const again: any = store({ n: 1 });
    const stopAgain = persist(again, key, t.storage);
    expect(json(again)).toEqual({ n: 109 });
    stopAgain();

    const d2 = device(), a = open(d2, { n: 1 }, key);
    a.s.n = 4;
    flush();
    d2.hear();
    failBackup(a.storage);
    const [name, raw] = liveLines(d2)[0];
    d2.data.set(name, "{bad");
    const bad = new StorageEvent("storage", { key: name, newValue: "{bad" });
    Object.defineProperty(bad, "storageArea", { value: a.storage });
    window.dispatchEvent(bad);
    d2.data.set(name, raw);
    const good = new StorageEvent("storage", { key: name, newValue: raw });
    Object.defineProperty(good, "storageArea", { value: a.storage });
    window.dispatchEvent(good);
    a.s.n = 8;
    flush();
    for (let i = 0; i < 110; i++) {
      a.s.n = i;
      flush();
    }
    expect(d2.data.get(name)).toBeUndefined();
    expect(liveLines(d2).length).toBeLessThan(20);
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
