/**
 * Compile-time check that the public store() signature still accepts the
 * optional second argument that main declares.
 */
import { describe, it, expect } from "vitest";
import { store } from "../../core";
import type { StoreContextOptions } from "../../core/store";

describe("store options parameter", () => {
  it("accepts the optional StoreContextOptions argument", () => {
    const options: StoreContextOptions = { context: "react" };
    const s = store({ a: 1 }, options);
    expect(s.a).toBe(1);
    expect(store({ a: 1 }).a).toBe(1);
  });
});
