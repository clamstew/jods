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
    expect(first.method).toMatch(/unbundled/i);
  });

  it("returns size-limit production figures beside unbundled dist estimates", () => {
    const result = estimateBundleSize({ subpaths: ["jods"] });
    expect(result.note).toMatch(/unbundled/i);
    expect(result.note).toMatch(/4\.58 kB/);
    expect(result.note).toMatch(/6\.48 kB/);
    expect(result.sizeLimit.entries.jods).toEqual(
      expect.objectContaining({
        storeBytes: 4585,
        storeFormatted: "4.58 kB",
        fullMainBytes: 6477,
        fullMainFormatted: "6.48 kB",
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
      expect.objectContaining({ bytes: 709, formatted: "709 B" })
    );
    expect(result.sizeLimit.entries["jods/persist/session"]).toEqual(
      expect.objectContaining({ bytes: 709, formatted: "709 B" })
    );
    expect(result.sizeLimit.entries["jods/persist/indexeddb"]).toEqual(
      expect.objectContaining({ bytes: 1049, formatted: "1.05 kB" })
    );
  });

  it("includes the live size-limit figure for jods/element", () => {
    const result = estimateBundleSize({ subpaths: ["jods/element"] });
    expect(result.sizeLimit.entries["jods/element"]).toEqual(
      expect.objectContaining({ bytes: 1831, formatted: "1.83 kB" })
    );
  });

  it("includes the live size-limit figure for jods/history", () => {
    const result = estimateBundleSize({ subpaths: ["jods/history"] });
    expect(result.sizeLimit.entries["jods/history"]).toEqual(
      expect.objectContaining({ bytes: 3837, formatted: "3.84 kB" })
    );
  });
});
