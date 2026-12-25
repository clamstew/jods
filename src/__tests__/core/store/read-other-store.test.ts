/**
 * A subscriber of one store that reads another store as a whole, with json()
 * or getState(), does not follow that one before 5.0 (#330). These end, or do
 * nothing new, only because of that. Elements do follow it: auto-track.test.ts.
 */
import { describe, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store } from "../../../index";
import { history } from "../../../history";
import { sync } from "../../../sync";
import { persist } from "../../../persist/local";

const tick = () => new Promise((done) => setTimeout(done));

describe("a subscriber that reads another store as a whole", () => {
  it.each<[string, (s: any) => unknown]>([
    ["json()", (s) => json(s)],
    ["getState()", (s) => s.getState()],
  ])("%s: it saves both, then writes to that one: one request", async (_, read) => {
    const notes = store({ n: 0 });
    const app = store({ savedAt: 0 });
    let requests = 0;
    let time = 0; // new each time: an equal value would end it too
    onUpdate(notes, async () => {
      JSON.stringify([read(notes), read(app)]);
      requests++;
      await tick();
      app.savedAt = ++time;
    });
    await tick();
    requests = 0;
    notes.n++;
    for (let i = 0; i < 5; i++) await tick();
    expect(requests).toBe(1);
  });

  it("a log gets one line for each change, and can be emptied", () => {
    const cart = store({ n: 0 });
    const log = store({ rows: [] as number[] });
    onUpdate(cart, () => {
      log.rows = [...json(log).rows, cart.n];
    });
    cart.n = 1;
    cart.n = 2;
    expect(json(log).rows).toEqual([0, 1, 2]);
    log.rows = [];
    expect(json(log).rows).toEqual([]);
  });

  it("history() of a store that holds another one has no step for that one", () => {
    const cart = store({ n: 0 });
    const app = store({ cart, page: 1 });
    const h = history(app);
    cart.n = 1;
    expect(h.entries).toHaveLength(1);
    h.undo();
    cart.n = 2;
    expect(app.cart.n).toBe(2);
  });

  it.each<[string, (s: any) => unknown]>([
    ["sync()", (s) => sync({ send() {}, onmessage: null, readyState: 1 } as any, s)],
    ["persist()", (s) => persist(s, "read-other", { debounceMs: 1e6 })],
  ])("%s for another store runs once", (_, start) => {
    const other = store({ x: 0 });
    const run = vi.fn(() => void start(other));
    store({ a: 0 }).subscribe(run);
    other.x = 1;
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("follows it through a computed()", () => {
    const other = store({ deep: { n: 0 } });
    const all = computed(() => json(other));
    const seen: number[] = [];
    onUpdate(store({ a: 0 }), () => void seen.push(all().deep.n));
    other.deep.n = 1;
    expect(seen).toEqual([0, 1]);
  });
});
