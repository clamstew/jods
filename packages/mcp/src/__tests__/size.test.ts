import { describe, expect, it } from "vitest";
import { estimateBundleSize, gzipBytes, SIZE_LIMIT_REFERENCE } from "../size.js";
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
    expect(first.method).toMatch(/unbundled/i);
  });

  it("returns size-limit production figures beside unbundled dist estimates", () => {
    const result = estimateBundleSize({ subpaths: ["jods"] });
    expect(result.note).toMatch(/unbundled/i);
    expect(result.note).toContain(SIZE_LIMIT_REFERENCE.entries.jods.storeFormatted);
    expect(result.note).toContain(SIZE_LIMIT_REFERENCE.entries.jods.fullMainFormatted);
    expect(result.sizeLimit.entries.jods).toEqual(
      expect.objectContaining({
        storeBytes: 4953,
        storeFormatted: "4.95 kB",
        fullMainBytes: 6704,
        fullMainFormatted: "6.70 kB",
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

  it("includes size-limit figures for lean persist subpaths", () => {
    const result = estimateBundleSize({
      subpaths: ["jods/persist/local", "jods/persist/session", "jods/persist/indexeddb"],
    });
    expect(result.sizeLimit.entries["jods/persist/local"]).toEqual(
      expect.objectContaining({ bytes: 1065, formatted: "1.06 kB" })
    );
    expect(result.sizeLimit.entries["jods/persist/session"]).toEqual(
      expect.objectContaining({ bytes: 747, formatted: "747 B" })
    );
    expect(result.sizeLimit.entries["jods/persist/indexeddb"]).toEqual(
      expect.objectContaining({ bytes: 1098, formatted: "1.10 kB" })
    );
  });

  it("includes the live size-limit figure for jods/element", () => {
    const result = estimateBundleSize({ subpaths: ["jods/element"] });
    expect(result.sizeLimit.entries["jods/element"]).toEqual(
      expect.objectContaining({ bytes: 1994, formatted: "1.99 kB" })
    );
  });

  it("includes the live size-limit figure for jods/history", () => {
    const result = estimateBundleSize({ subpaths: ["jods/history"] });
    expect(result.sizeLimit.entries["jods/history"]).toEqual(
      expect.objectContaining({ bytes: 3358, formatted: "3.36 kB" })
    );
  });
});
