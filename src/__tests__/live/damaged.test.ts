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
});
