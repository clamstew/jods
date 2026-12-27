/**
 * 5.x development hint for jods 6.0 Change 1: onUpdate() / subscribe() will
 * only re-run for properties read synchronously. Silent in 6.0, so 5.x warns
 * once in development when a callback relies on Slot / MOVED / shallow reads.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json } from "../../../index";

type Dev = typeof import("../../../index.dev");

let dev: Dev;
let warn: any;

beforeEach(async () => {
  vi.resetModules();
  dev = await import("../../../index.dev");
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  // G is shared via Symbol.for across module resets; drop the hook so other files stay quiet.
  const { G } = await import("../../../core/store/engine");
  G.legacy = undefined;
});

const said = () =>
  warn.mock.calls
    .map((call: unknown[]) => call.join(" "))
    .filter((text: string) => text.startsWith("[jods]"));

const MIGRATE = "onUpdate() and subscribe() only re-run for properties read synchronously";

describe("6.0 onUpdate migration hint (development)", () => {
  describe("warns once for silent 5.x patterns", () => {
    it("deferred read of a captured array reference", () => {
      const s = dev.store({ rows: [{ n: 1 }, { n: 1 }] });
      let captured: typeof s.rows | undefined;
      dev.onUpdate(s, () => {
        captured = s.rows;
      });
      expect(said()).toEqual([]);

      s.rows[0].n = 2;
      expect(captured![0].n).toBe(2);
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);

      s.rows[0].n = 3;
      expect(said()).toHaveLength(1);
    });

    it("shallow spread, then a deeper nested write", () => {
      const s = dev.store({ obj: { deep: { x: 1 }, keep: 1 } });
      const copies: object[] = [];
      dev.onUpdate(s, () => {
        copies.push({ ...s.obj });
      });
      expect(said()).toEqual([]);

      s.obj.deep.x = 2;
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      s.obj.deep.x = 3;
      expect(said()).toHaveLength(1);
    });

    it("Object.keys, then a value edit to an existing key", () => {
      const s = dev.store({ map: { a: 1, b: 2 } });
      const keys: string[][] = [];
      dev.onUpdate(s, () => {
        keys.push(Object.keys(s.map));
      });
      expect(said()).toEqual([]);

      s.map.a = 2;
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      s.map.b = 3;
      expect(said()).toHaveLength(1);
    });

    it("nested store reference only, then a write inside", () => {
      const inner = dev.store({ v: 1 });
      const outer = dev.store({ inner });
      dev.onUpdate(outer, () => {
        void outer.inner;
      });
      expect(said()).toEqual([]);

      inner.v = 2;
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      inner.v = 3;
      expect(said()).toHaveLength(1);
    });

    it("array move under a shallow root read (Slot / MOVED legacy path)", () => {
      const s = dev.store({ items: [{ n: 1 }, { n: 2 }] });
      const lists: unknown[] = [];
      dev.onUpdate(s, () => {
        lists.push(s.items);
      });
      expect(said()).toEqual([]);

      s.items.push({ n: 3 });
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      s.items.reverse();
      expect(said()).toHaveLength(1);
    });
  });

  describe("does not warn for 6.0-safe callbacks", () => {
    it("whole-store callback that reads nothing", () => {
      const s = dev.store({ rows: [{ n: 1 }] });
      const saved: number[] = [];
      dev.onUpdate(s, () => {
        saved.push(1);
      });
      s.rows[0].n = 2;
      s.rows.push({ n: 3 });
      expect(saved.length).toBeGreaterThan(1);
      expect(said()).toEqual([]);
    });

    it("fine-grained read of one row when another row changes", () => {
      const s = dev.store({ rows: [{ n: 1 }, { n: 1 }] });
      const seen: number[] = [];
      dev.onUpdate(s, () => {
        seen.push(s.rows[0].n);
      });
      s.rows[1].n = 9;
      expect(seen.length).toBeGreaterThan(1);
      expect(said()).toEqual([]);
    });

    it("fine-grained read when that same property changes", () => {
      const s = dev.store({ rows: [{ n: 1 }, { n: 1 }] });
      const seen: number[] = [];
      dev.onUpdate(s, () => {
        seen.push(s.rows[0].n);
      });
      s.rows[0].n = 2;
      expect(seen.at(-1)).toBe(2);
      expect(said()).toEqual([]);
    });

    it("json(s)", () => {
      const s = dev.store({ rows: [{ n: 1 }], obj: { deep: { x: 1 } } });
      const snaps: unknown[] = [];
      dev.onUpdate(s, () => {
        snaps.push(json(s));
      });
      s.rows[0].n = 2;
      expect(snaps.length).toBeGreaterThan(1);
      expect(said()).toEqual([]);
    });

    it("JSON.stringify(s.rows)", () => {
      const s = dev.store({ rows: [{ n: 1 }] });
      const texts: string[] = [];
      dev.onUpdate(s, () => {
        texts.push(JSON.stringify(s.rows));
      });
      s.rows[0].n = 2;
      expect(texts.at(-1)).toContain('"n":2');
      expect(said()).toEqual([]);
    });

    it("getState()", () => {
      const s = dev.store({ rows: [{ n: 1 }] });
      const states: unknown[] = [];
      s.subscribe(() => {
        states.push(s.getState());
      });
      s.rows[0].n = 2;
      expect(states.length).toBeGreaterThan(1);
      expect(said()).toEqual([]);
    });
  });

  it("names a clear action in the warning", () => {
    const s = dev.store({ rows: [{ n: 1 }] });
    dev.onUpdate(s, () => {
      void s.rows;
    });
    s.rows[0].n = 2;
    const text = said()[0];
    expect(text).toContain("json");
    expect(text).toMatch(/read nothing|whole-store|read the properties/i);
  });
});

const root = resolve(__dirname, "../../../..");
describe.skipIf(!existsSync(resolve(root, "dist/index.js")))(
  "production dist emits no migration hint",
  () => {
    it("runs the silent-breakage scenarios with zero warnings", () => {
      const out = execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
      import { store, onUpdate, json, computed } from "jods";
      const warnings = [];
      console.warn = (...args) => warnings.push(args.join(" "));
      const s = store({ rows: [{ n: 1 }, { n: 1 }], obj: { deep: { x: 1 } }, map: { a: 1 }, items: [{ n: 1 }] });
      const inner = store({ v: 1 });
      const outer = store({ inner });
      let captured;
      onUpdate(s, () => { captured = s.rows; });
      onUpdate(s, () => { void ({ ...s.obj }); });
      onUpdate(s, () => { void Object.keys(s.map); });
      onUpdate(s, () => { void s.items; });
      onUpdate(outer, () => { void outer.inner; });
      onUpdate(s, () => { void json(s); });
      onUpdate(s, () => {});
      onUpdate(s, () => { void s.rows[0].n; });
      const view = computed(() => s.items);
      void view();
      s.rows[0].n = 2;
      s.rows[1].n = 3;
      s.obj.deep.x = 2;
      s.map.a = 2;
      s.items.push({ n: 2 });
      inner.v = 2;
      console.log(JSON.stringify({ warnings, captured: captured[0].n, view: view().length }));
      `,
        ],
        { cwd: root, encoding: "utf8" }
      ).trim();
      const result = JSON.parse(out);
      expect(result.warnings).toEqual([]);
      expect(result.captured).toBe(2);
      expect(result.view).toBe(2);
    });
  }
);
