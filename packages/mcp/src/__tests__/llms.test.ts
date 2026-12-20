import { describe, expect, it } from "vitest";
import { LLMS_URI, readLlmsResource } from "../llms.js";

describe("jods://llms.txt", () => {
  it("returns a resource payload even when llms.txt is absent", () => {
    const resource = readLlmsResource();
    expect(resource.uri).toBe(LLMS_URI);
    expect(resource.mimeType).toBe("text/plain");
    expect(resource.text.length).toBeGreaterThan(0);
    if (resource.path) {
      expect(resource.path).toMatch(/llms\.txt$/);
      expect(resource.text.length).toBeGreaterThan(20);
    } else {
      expect(resource.text).toMatch(/llms\.txt/);
    }
  });
});
