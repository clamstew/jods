import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { onUpdate } from "../../../life-cycle/on-update";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { follow } from "../../helpers/follow";
import { flush } from "../../../index";

describe("onUpdate computed snapshots (#197)", () => {
  it("delivers evaluated same-store computed values on snap", () => {
    const s = store({ firstName: "Burt", lastName: "Macklin", fullName: "" as any });
    s.fullName = computed(() => `${s.firstName} ${s.lastName}`);

    const seen: unknown[] = [];
    follow(s, (snap) => {
      seen.push(snap.fullName);
    });

    expect(seen).toEqual(["Burt Macklin"]);
    expect(typeof seen[0]).toBe("string");
    expect(json(s).fullName).not.toBe("Burt Macklin");
    expect(typeof json(s).fullName).toBe("function");

    s.firstName = "Michael";
    expect(seen).toEqual(["Burt Macklin", "Michael Macklin"]);
    expect(json(s).fullName).toBe("Michael Macklin");
  });

  it("delivers evaluated cross-store computed values on snap", () => {
    const orders = store({ subtotal: 200 });
    const settings = store({ taxRate: 10 });
    const analytics = store({ total: 0 as any });
    analytics.total = computed(() =>
      Math.round(orders.subtotal * (1 + settings.taxRate / 100))
    );

    let snapTotal: unknown;
    follow(analytics, (snap) => {
      snapTotal = snap.total;
    });

    expect(analytics.total).toBe(220);
    expect(json(analytics).total).toBe(220);
    expect(snapTotal).toBe(220);
    expect(typeof snapTotal).toBe("number");
  });

  it("evaluates computed values on prev as well as snap", () => {
    const s = store({ n: 2, doubled: 0 as any });
    s.doubled = computed(() => s.n * 2);

    const pairs: Array<{ snap: unknown; prev: unknown }> = [];
    follow(s, (snap, prev) => {
      pairs.push({ snap: snap.doubled, prev: prev?.doubled });
    });

    expect(pairs[0].snap).toBe(4);
    expect(typeof pairs[0].prev).not.toBe("function");

    s.n = 5;
    flush();
    expect(pairs[1]).toEqual({ snap: 10, prev: 4 });
    expect(typeof pairs[1].prev).toBe("number");

    s.n = 6;
    flush();
    expect(pairs[2]).toEqual({ snap: 12, prev: 10 });
  });

  it("does not invoke plain non-computed function properties", () => {
    const fn = vi.fn(() => 42);
    const s = store({ n: 1, fn });

    let snapFn: unknown;
    follow(s, (snap) => {
      snapFn = snap.fn;
    });

    expect(fn).not.toHaveBeenCalled();
    expect(snapFn).toBe(fn);
    expect(typeof snapFn).toBe("function");

    s.n = 2;
    flush();
    expect(fn).not.toHaveBeenCalled();
    expect(snapFn).toBe(fn);
  });

  it("does not walk nested computed keys on onUpdate snapshots", () => {
    const s = store({
      user: { firstName: "Burt", lastName: "Macklin" } as {
        firstName: string;
        lastName: string;
        fullName?: unknown;
      },
    });
    s.user.fullName = computed(
      () => `${s.user.firstName} ${s.user.lastName}`
    );

    let snapName: unknown;
    follow(s, (snap) => {
      snapName = snap.user.fullName;
    });

    expect(s.user.fullName).toBe("Burt Macklin");
    expect(json(s).user.fullName).toBe("Burt Macklin");
    expect(typeof snapName).toBe("function");
    expect(typeof json(s).user.fullName).toBe("function");

    s.user.firstName = "Michael";
    expect(typeof snapName).toBe("function");
    expect(json(s).user.fullName).toBe("Michael Macklin");
    expect(typeof json(s).user.fullName).toBe("function");
  });

  it("does not loop when computed properties read the store inside onUpdate", () => {
    const s = store({ n: 1, doubled: 0 as any, label: "" as any });
    s.doubled = computed(() => s.n * 2);
    s.label = computed(() => `n=${s.n}, d=${s.doubled}`);

    let calls = 0;
    follow(s, (snap) => {
      calls++;
      if (calls > 10) throw new Error("onUpdate snapshot evaluation looped");
      flush();
      expect(snap.doubled).toBe(s.n * 2);
      expect(snap.label).toBe(`n=${s.n}, d=${s.n * 2}`);
      void s.n;
    });

    s.n = 3;
    flush();
    expect(calls).toBe(2);
    expect(s.doubled).toBe(6);
  });

  it("survives cyclic computed reads during snapshot evaluation", () => {
    const s = store({ x: 1, y: 0 as any, z: 0 as any });
    s.y = computed(() => (s.z as number) + s.x);
    s.z = computed(() => s.y as number);

    let calls = 0;
    flush();
    expect(() => {
      follow(s, (snap) => {
        calls++;
        if (calls > 10) throw new Error("cyclic computed snapshot looped");
        void snap.y;
        void snap.z;
      });
    }).not.toThrow();
    expect(calls).toBe(1);

    s.x = 2;
    flush();
    expect(calls).toBe(2);
  });

  it("does not subscribe a snap-only reader to foreign stores", () => {
    const orders = store({ subtotal: 200 });
    const settings = store({ taxRate: 10 });
    const analytics = store({ total: 0 as any, note: "a" });
    analytics.total = computed(() =>
      Math.round(orders.subtotal * (1 + settings.taxRate / 100))
    );

    const bare = vi.fn();
    const proxyReader = vi.fn(() => {
      void analytics.total;
    });

    onUpdate(analytics, bare);
    onUpdate(analytics, proxyReader);
    bare.mockClear();
    proxyReader.mockClear();

    orders.subtotal = 300;
    flush();
    expect(bare).not.toHaveBeenCalled();
    expect(proxyReader).toHaveBeenCalledTimes(1);

    analytics.note = "b";
    flush();
    expect(bare).toHaveBeenCalled();
  });

  it("keeps nested object identity when no nested computed is present", () => {
    const s = store({ items: [1, 2], count: 0 });
    follow(s, (snap) => {
      expect(snap.items).toBe(json(s).items);
    });
    s.count = 1;
  });

  it("keeps nested array identity when a top-level computed is present", () => {
    const s = store({ items: [1, 2], n: 1, doubled: 0 as any });
    s.doubled = computed(() => s.n * 2);
    follow(s, (snap) => {
      expect(snap.doubled).toBe(s.n * 2);
      expect(snap.items).toBe(json(s).items);
    });
    s.n = 2;
  });

  it("keeps prev in sync after skipInitialCall waves before a computed is attached", () => {
    const s = store({ n: 1, doubled: 0 as any });
    const pairs: Array<{ snapN: number; prevN: number | undefined; prevD: unknown }> = [];

    follow(s, (snap, prev) => {
        pairs.push({ snapN: snap.n, prevN: prev?.n, prevD: prev?.doubled });
        flush();
      },
      { skipInitialCall: true }
    );
    flush();

    s.n = 2;
    flush();
    s.n = 3;
    flush();
    s.doubled = computed(() => s.n * 2);
    flush();

    expect(pairs[0]).toEqual({ snapN: 2, prevN: 1, prevD: 0 });
    expect(pairs[1]).toEqual({ snapN: 3, prevN: 2, prevD: 0 });
    expect(pairs[2].snapN).toBe(3);
    expect(pairs[2].prevN).toBe(3);
    expect(pairs[2].prevD).toBe(0);
    expect(typeof pairs[2].prevD).not.toBe("function");
  });

  it("isolates a throwing computed so later subscribers still run", () => {
    const s = store({ n: 1, boom: 0 as any });
    s.boom = computed(() => {
      if (s.n > 1) throw new Error("computed boom");
      return s.n;
    });
    flush();

    const first = vi.fn(() => {
      try {
        void s.boom;
        flush();
      } catch {
        // its own business
      }
    });
    const second = vi.fn();
    onUpdate(s, first);
    flush();
    onUpdate(s, second);
    flush();
    first.mockClear();
    flush();
    second.mockClear();
    flush();

    expect(() => {
      s.n = 2;
      flush();
    }).not.toThrow();
    expect(s.n).toBe(2);
    expect(first).toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
  });
});
