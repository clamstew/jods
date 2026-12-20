import { describe, expect, it } from "vitest";
import { estimateBundleSize, gzipBytes } from "../size.js";
import { formatBytes } from "../format.js";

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
  });

  it("gzips a known payload the same way as the helper", () => {
    const payload = "jods-mcp-size-fixture";
    expect(gzipBytes(payload)).toBe(gzipBytes(Buffer.from(payload)));
  });

  it("rejects unknown subpaths", () => {
    expect(() => estimateBundleSize({ subpaths: ["jods/nope"] })).toThrow(/Unknown subpath/);
  });
});
