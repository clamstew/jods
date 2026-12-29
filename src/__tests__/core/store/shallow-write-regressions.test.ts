import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { assign } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";
import { flush, onUpdate } from "../../../index";
import { printed } from "../../../test/engineTestUtils";

/**
 * Regressions for #88 follow-ups: pb / notify correctness and assign
 * semantics matching main (0617af7).
 */
describe("shallow-write regressions (#88 follow-up)", () => {
  describe("pb stays current across nested root-signal replacements", () => {
    it("keeps subscriber snapshots in sync after top-level array mutators", () => {
      const s = store({ items: [1], count: 0 });
      const seen: Array<{ items: number[]; count: number }> = [];
      follow(s, (state) => {
        seen.push({
          items: [...(state.items as number[])],
          count: state.count as number,
        });
      });
      seen.length = 0;

      s.items.push(2);
      s.items.push(3);
      s.count = 1;

      flush();
      expect(json(s).items).toEqual([1, 2, 3]);
      expect(seen.at(-1)?.items).toEqual([1, 2, 3]);
      expect(seen.at(-1)?.count).toBe(1);
    });

    it("advances pb after array mutators with zero subscribers", () => {
      const s = store({ items: [1], count: 0 });
      s.items.push(2);
      s.items.push(3);
      s.count = 1;

      const sub = vi.fn();
      follow(s, sub);
      expect(sub.mock.calls[0][0].items).toEqual([1, 2, 3]);
      expect(json(s).items).toEqual([1, 2, 3]);
    });

    it("keeps subscriber snapshots in sync after nested delete + nested set", () => {
      const s = store({
        obj: { a: 1, b: 2 } as { a?: number; b: number },
        count: 0,
      });
      const seen: Array<{ obj: Record<string, number>; count: number }> = [];
      follow(s, (state) => {
        seen.push({
          obj: { ...(state.obj as Record<string, number>) },
          count: state.count as number,
        });
      });
      seen.length = 0;

      delete s.obj.a;
      s.obj.b = 99;
      s.count = 1;

      flush();
      expect(json(s).obj).toEqual({ b: 99 });
      expect(seen.at(-1)?.obj).toEqual({ b: 99 });
      expect(seen.at(-1)?.count).toBe(1);
    });
  });

  describe("writes inside a subscriber", () => {
    it("keeps nested writes in later notification snapshots", () => {
      const s = store({ a: 0, b: 0 });
      const snaps: Array<{ a: number; b: number }> = [];

      follow(s, (state) => {
        snaps.push({ a: state.a as number, b: state.b as number });
        if (state.a === 1 && state.b === 0) {
          s.b = 5;
        }
      });
      snaps.length = 0;

      s.a = 1;
      flush();
      expect(json(s)).toEqual({ a: 1, b: 5 });

      snaps.length = 0;
      s.a = 2;
      flush();
      expect(json(s)).toEqual({ a: 2, b: 5 });
      expect(snaps[0]).toEqual({ a: 2, b: 5 });
      expect(snaps[0].b).toBe(5);
    });
  });

  describe("subscriber throws", () => {
    it("still advances pb and clears the shared snapshot slot", () => {
      const s = store({ a: 0, b: 0 });
      let throws = true;
      follow(s, (state) => {
        if (throws && state.a === 1) {
          throws = false;
          throw new Error("boom");
        }
      });

      expect(printed(() => {
        s.a = 1;
      })).toContain("boom");

      const snaps: Array<{
        st: { a: number; b: number };
        prev: { a: number; b: number };
      }> = [];
      follow(s, (st, prev) => {
        snaps.push({
          st: { a: st.a as number, b: st.b as number },
          prev: {
            a: (prev as any)?.a as number,
            b: (prev as any)?.b as number,
          },
        });
      });
      snaps.length = 0;

      s.b = 2;
      flush();
      expect(json(s)).toEqual({ a: 1, b: 2 });
      expect(snaps[0].st).toEqual({ a: 1, b: 2 });
      expect(snaps[0].prev).toEqual({ a: 1, b: 0 });
    });
  });

  describe("delivered state is not the stored COW base", () => {
    it("ignores mutations to the state object handed to subscribers on the next write", () => {
      const s = store({ a: 0, b: 0 });
      const snaps: Array<{ a: number; b: number }> = [];

      follow(s, (state) => {
        // Snapshot before mutating, next wave must not see prior mutations.
        snaps.push({ a: state.a as number, b: state.b as number });
        if ((state.a as number) >= 1) {
          (state as any).b = 999;
        }
      });
      snaps.length = 0;

      s.a = 1;
      flush();
      expect(snaps[0]).toEqual({ a: 1, b: 0 });
      expect(json(s)).toEqual({ a: 1, b: 0 });

      snaps.length = 0;
      s.a = 2;
      // If pb were the same object subscribers mutate, this would be b: 999.
      flush();
      expect(snaps[0]).toEqual({ a: 2, b: 0 });
      expect(json(s)).toEqual({ a: 2, b: 0 });
    });
  });

  describe("assign public API", () => {
    it("does not notify on an empty assign() or unchanged values", () => {
      const s = store({ count: 0, name: "a" });
      let fires = 0;
      onUpdate(s, () => {
        fires++;
      });
      fires = 0;

      assign(s, {});
      flush();
      expect(fires).toBe(0);

      assign(s, { count: 0 });
      flush();
      expect(fires).toBe(0);
    });

    it("does not notify a dep-tracked subscriber for an unrelated key", () => {
      const s = store({ a: 1, b: 2 });
      let fires = 0;
      onUpdate(s, () => {
        void s.b;
        fires++;
      });
      fires = 0;

      assign(s, { a: 99 });
      flush();
      expect(fires).toBe(0);
      expect(json(s)).toEqual({ a: 99, b: 2 });

      s.b = 3;
      flush();
      expect(fires).toBeGreaterThan(0);
    });

    it("ignores read-only computed keys (including assign(json(s)))", () => {
      const s = store<{ count: number; double?: number }>({ count: 1 });
      s.double = computed(function (this: { count: number }) {
        return this.count * 2;
      }) as any;

      expect(() => assign(s, json(s))).not.toThrow();
      expect(s.double).toBe(2);

      s.count = 5;
      expect(s.double).toBe(10);
      // getState still surfaces the computed via ck / proxy read
      expect(json(s).count).toBe(5);
    });

    it("copies own keys only (not inherited prototype properties)", () => {
      const proto = { inherited: 1 };
      const patch = Object.create(proto) as { own: number; inherited?: number };
      patch.own = 2;

      const s = store({ own: 0, count: 0 });
      assign(s, patch);

      const state = json(s);
      expect(state.own).toBe(2);
      expect(state.count).toBe(0);
      expect(Object.prototype.hasOwnProperty.call(state, "inherited")).toBe(
        false
      );
      expect((s as any).inherited).toBeUndefined();
    });
  });
});
