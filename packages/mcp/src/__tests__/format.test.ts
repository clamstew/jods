import { describe, expect, it } from "vitest";
import { countLoc, formatBytes } from "../format.js";

describe("formatBytes", () => {
  it("formats values under 1000 as B", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(401)).toBe("401 B");
    expect(formatBytes(999)).toBe("999 B");
  });

  it("formats values of 1000 and above as kB", () => {
    expect(formatBytes(1000)).toBe("1.00 kB");
    expect(formatBytes(1831)).toBe("1.83 kB");
    expect(formatBytes(4584)).toBe("4.58 kB");
  });

  it("rejects invalid sizes", () => {
    expect(() => formatBytes(-1)).toThrow();
    expect(() => formatBytes(Number.NaN)).toThrow();
  });
});

describe("countLoc", () => {
  it("counts non-empty lines", () => {
    expect(countLoc("")).toBe(0);
    expect(countLoc("a\n\n b \n")).toBe(2);
  });
});
