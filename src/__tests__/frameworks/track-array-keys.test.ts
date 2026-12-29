import { describe, expect, it, vi } from "vitest";
import { store, flush } from "../..";
import { track, view } from "../../frameworks/track";
import { changed } from "../../core/store/engine";

function countOwnKeys(target: object, run: () => void) {
  const own = Reflect.ownKeys;
  let calls = 0;
  const spy = vi.spyOn(Reflect, "ownKeys").mockImplementation((o) => {
    if (o === target) calls++;
    return own(o);
  });
  try {
    run();
    flush();
  } finally {
    spy.mockRestore();
  }
  return calls;
}

describe("track array key-set reads", () => {
  it("does not enumerate an array on every has check while mapping", () => {
    const n = 200;
    const s = store({
      items: Array.from({ length: n }, (_, i) => ({ text: String(i) })),
    });
    const box = view();
    const items = track(s, box).items;
    const mapCalls = countOwnKeys(s.items, () => {
      items.map((item: { text: string }) => item.text);
    });
    const changedCalls = countOwnKeys(s.items, () => {
      changed(box);
      });
      expect(mapCalls).toBeLessThan(n);
    expect(changedCalls).toBeLessThan(n);
  });

  it("sees a deleted index, a filled hole, and a custom key, and not a Symbol key", () => {
    const tag = Symbol("tag");
    const items: Array<string | undefined> & { extra?: number; [tag]?: number } = [
      "a",
      "b",
      "c",
    ];
    const s = store({ items });
    const box = view();
    const st = track(s, box);
    expect(
      st.items.map((x: string | undefined, i: number) => (i in st.items ? x : "-")).join(",")
    ).toBe("a,b,c");
    expect("extra" in st.items).toBe(false);
    expect(tag in st.items).toBe(false);

    delete s.items[1];
    expect(s.items.length).toBe(3);
    expect(changed(box)).toBeTruthy();

    box.l = [];
    box.on = 1;
    const again = track(s, box);
    void (1 in again.items);
    s.items[1] = "b";
    expect(changed(box)).toBeTruthy();

    box.l = [];
    const keyed = track(s, box);
    void ("extra" in keyed.items);
    (s.items as typeof items).extra = 1;
    expect(s.items.length).toBe(3);
    expect(changed(box)).toBeTruthy();

    box.l = [];
    const sym = track(s, box);
    void (tag in sym.items);
    (s.items as typeof items)[tag] = 1;
    expect(s.items.length).toBe(3);
    expect(changed(box)).toBeFalsy();
    (s.items as typeof items & { more?: number }).more = 1;
    expect(changed(box)).toBeTruthy();
  });
});
