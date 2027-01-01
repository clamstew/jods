// What the second review of 7.0 found about saving and sharing. Each one says what is expected, and fails at b45beecb5
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, store } from "../../index";
import { persist as big } from "../../live";
import { persist as keep, serve } from "../../live/server";
import { closeAll, device, later, open as openWith } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });
const open = (d: any, start: any, how: any = big, key = "app") => openWith(d, start as any, key, how) as any;
describe("jods/live: a getter in an object, where the others have data", () => {
  const start = () => ({ cart: { items: [] as any[], get total() { return this.items.length; } }, note: "" });
  it("6 what is saved is there after the second page load too, with the lines of the upgrade page", () => {
    const d = device(), error = vi.spyOn(console, "error").mockImplementation(() => {});
    const before = open(d, start()); before.s.cart.items.push({ id: 1 }); before.s.note = "mine"; flush(); before.stop();
    const load = () => {
      const t = open(d, start(), big), old = t.storage.getItem("app");
      if (old) { Object.assign(t.s, JSON.parse(old)); t.storage.removeItem("app"); }
      flush();
      return t;
    };
    load().stop();
    const { s } = load();
    expect([s.cart.items.length, s.cart.total, s.note, error.mock.calls.length]).toEqual([1, 1, "mine", 0]);
  });
  it("7 a file from before the getter, and a message of a page with the older version of the app", () => {
    const folder = mkdtempSync(join(tmpdir(), "jods-")), file = join(folder, "a.jsonl"), on: any = {};
    const socket: any = { addEventListener: (type: string, fn: any) => (on[type] = fn), removeEventListener() {}, send() {}, readyState: 1 };
    try {
      const old = store({ cart: { items: [] as any[], total: 0 }, note: "" }); later(keep(old, file)); serve(old, socket);
      old.cart.items.push({ id: 1 }); old.cart.total = 1; old.note = "saved"; flush();
      const now = store(start()); later(keep(now, file)); serve(now, socket);
      expect([now.cart.items.length, now.cart.total, now.note]).toEqual([1, 1, "saved"]);
      on.message({ data: JSON.stringify({ ops: [[Date.now(), "page", ["cart", "total"], 7]] }) });
      expect(now.cart.total).toBe(1);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
  it("8 after an error while something comes in, what is changed here is still saved", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = device(), start = () => ({ user: { name: "" }, note: "" }), a = open(d, start(), big), b = open(d, start(), big), seen = vi.fn(); d.hear();
    window.addEventListener("error", seen); // a saved line that cannot be applied is reported, and the storage handler does not throw
    Object.defineProperty(a.s.user, "name", { writable: false });
    b.s.user.name = "Eva"; flush(); d.hear();
    window.removeEventListener("error", seen);
    expect(seen).toHaveBeenCalledTimes(0);
    a.s.note = "written after that"; flush(); d.hear();
    expect(json(open(d, start(), big).s).note).toBe("written after that");
  });
});
