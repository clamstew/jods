import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { estimateBundleSize, gzipBytes, productionSizes, SIZE_LIMIT_REFERENCE } from "../size.js";
import { SUBPATHS } from "../constants.js";
import { formatBytes } from "../format.js";

const { version, entries: sizes } = JSON.parse(
  readFileSync(new URL("../../../../bench/sizes.json", import.meta.url), "utf8")
) as { version: string; entries: Record<string, number> };

const measured = (subpath: string) => ({
  bytes: sizes[subpath],
  formatted: formatBytes(sizes[subpath]),
});

describe("estimate_bundle_size", () => {
  it("measures gzipped dist files and formats deterministically", () => {
    const first = estimateBundleSize({ subpaths: ["jods/h", "jods/list"] });
    const second = estimateBundleSize({ subpaths: ["jods/h", "jods/list"] });
    expect(first).toEqual(second);
    expect(first.entries).toHaveLength(2);
    for (const entry of first.entries) {
      expect(entry.bytes).toBeGreaterThan(0);
      expect(entry.formatted).toBe(formatBytes(entry.bytes));
    }
    expect(first.totalFormatted).toBe(formatBytes(first.totalBytes));
    expect(first.method).toMatch(/gzipSync/);
    expect(first.method).toMatch(/unbundled/i);
  });

  it("returns size-limit production figures beside unbundled dist estimates", () => {
    const result = estimateBundleSize({ subpaths: ["jods"] });
    expect(result.note).toMatch(/unbundled/i);
    expect(result.note).toContain(SIZE_LIMIT_REFERENCE.entries.jods.storeFormatted);
    expect(result.note).toContain(SIZE_LIMIT_REFERENCE.entries.jods.fullMainFormatted);
    expect(result.sizeLimit.entries.jods).toEqual(
      expect.objectContaining({
        storeBytes: sizes.store,
        storeFormatted: formatBytes(sizes.store),
        fullMainBytes: sizes.jods,
        fullMainFormatted: formatBytes(sizes.jods),
      })
    );
    expect(result.totalBytes).toBeGreaterThan(result.sizeLimit.entries.jods.fullMainBytes);
  });

  it("gzips a known payload the same way as the helper", () => {
    const payload = "jods-mcp-size-fixture";
    expect(gzipBytes(payload)).toBe(gzipBytes(Buffer.from(payload)));
  });

  it("rejects unknown subpaths", () => {
    expect(() => estimateBundleSize({ subpaths: ["jods/nope"] })).toThrow(/Unknown subpath/);
  });

  it("returns the measured size of every subpath, from bench/sizes.json", () => {
    const subpaths = SUBPATHS.filter((subpath) => subpath !== "jods");
    const { sizeLimit } = estimateBundleSize({ subpaths: [...subpaths] });
    expect(sizeLimit.version).toBe(version);
    for (const subpath of subpaths) {
      expect(sizes[subpath], subpath).toBeGreaterThan(0);
      expect(sizeLimit.entries[subpath]).toEqual(measured(subpath));
    }
  });

  it("gives sizes that add up", () => {
    const text = productionSizes(["jods", "jods/element", "jods/html"]);
    const [total, ...parts] = [...text.matchAll(/([\d.]+) kB/g)].map(([, size]) => Number(size));
    expect(parts).toHaveLength(3);
    expect(total).toBeCloseTo(parts.reduce((sum, size) => sum + size), 1);
    // As measured for the whole app, within 2%.
    const app = JSON.parse(readFileSync("../../bench/sizes.json", "utf8")).apps["store + jods/element + jods/html"];
    expect(Math.abs(total * 1000 - app) / app).toBeLessThan(0.02);
  });
});
