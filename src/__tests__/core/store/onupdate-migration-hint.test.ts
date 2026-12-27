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
afterEach(() => {
  vi.restoreAllMocks();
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

    it("computed value that returns an array, when the array is reordered", () => {
      const s = dev.store({ items: [1, 2, 3] });
      const items = dev.computed(() => s.items);
      let runs = 0;
      s.subscribe(() => {
        void items();
        runs++;
      });
      expect(said()).toEqual([]);

      s.items.reverse();
      expect(runs).toBe(2);
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      s.items.reverse();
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

  describe("does not warn for reads that follow the changed object", () => {
    it("one-level read and a write to a sibling property", () => {
      const s = dev.store({ user: { name: "A", age: 1 } });
      dev.onUpdate(s, () => {
        void s.user.name;
      });
      s.user.age = 2;
      expect(said()).toEqual([]);
    });

    it("dynamic branch and a write to a sibling property", () => {
      const s = dev.store({ flag: true, a: { x: 1, y: 1 }, b: { y: 1 } });
      dev.onUpdate(s, () => {
        void (s.flag ? s.a.x : s.b.y);
      });
      s.a.y = 20;
      expect(said()).toEqual([]);
    });

    it("JSON.stringify of an empty object and a new property", () => {
      const s = dev.store({ user: {} as Record<string, number> });
      dev.onUpdate(s, () => {
        void JSON.stringify(s.user);
      });
      s.user.a = 1;
      expect(said()).toEqual([]);
    });

    it("history's own subscribers, while a user subscriber still warns", async () => {
      const { history } = await import("../../../history");
      const app = dev.store({ user: { name: "A" }, rows: [{ n: 1 }] });
      const appHistory = history(app);
      app.user.name = "B";
      app.rows[0].n = 2;
      expect(said()).toEqual([]);

      dev.onUpdate(app, () => {
        void app.user;
      });
      app.user.name = "C";
      expect(said()).toEqual([expect.stringContaining(MIGRATE)]);
      appHistory.destroy();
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
const fixture = resolve(__dirname, "fixtures/migration-hint.mjs");
const positives = [
  "capturedArray",
  "capturedObject",
  "shallowSpread",
  "objectKeys",
  "nestedStore",
  "movedOnly",
];
const negatives = [
  "fineGrained",
  "dynamicBranch",
  "emptyObject",
  "history",
  "persist",
  "sync",
];

function runBuilt(entry: string, names: string[]) {
  const args = entry.startsWith("condition") ? ["-C", "development"] : [];
  const out = execFileSync(
    process.execPath,
    [...args, fixture, entry, names.join(","), "jods"],
    { cwd: root, encoding: "utf8", timeout: 10000 }
  );
  return JSON.parse(out) as {
    results: Record<string, string[]>;
    entryWarnings: string[];
  };
}

describe.skipIf(!existsSync(resolve(root, "dist/index.dev.js")))(
  "built development entries emit the migration hint",
  () => {
    describe.each([
      ["dist/index.dev.js", "index.dev.js"],
      ["node -C development import", "condition"],
      ["dist/index.dev.cjs", "index.dev.cjs"],
      ["node -C development require", "condition-cjs"],
    ])("%s", (_label, entry) => {
      it.each(positives)("%s warns once", (name) => {
        const out = runBuilt(entry, [name]);
        expect(out.results[name]).toEqual([expect.stringContaining(MIGRATE)]);
        expect(out.entryWarnings).toEqual([
          expect.stringContaining("store() got an array"),
        ]);
      });

      it("stays silent for fine-grained reads and internal subscribers", () => {
        const out = runBuilt(entry, [...negatives, "capturedArray"]);
        for (const name of negatives) expect(out.results[name], name).toEqual([]);
        // The silent cases did not use up the one warning.
        expect(out.results.capturedArray).toEqual([expect.stringContaining(MIGRATE)]);
        expect(out.entryWarnings).toEqual([
          expect.stringContaining("store() got an array"),
        ]);
      });
    });
  }
);

describe.skipIf(!existsSync(resolve(root, "dist/index.js")))(
  "production dist emits no migration hint",
  () => {
    it.each(["index.js", "index.cjs", "production-package"])(
      "%s stays silent for every case",
      (entry) => {
        const names = [...positives, ...negatives];
        const out = runBuilt(entry, names);
        for (const name of names) expect(out.results[name], name).toEqual([]);
        expect(out.entryWarnings).toEqual([]);
      }
    );
  }
);
