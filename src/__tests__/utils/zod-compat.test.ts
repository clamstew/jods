/**
 * Smoke tests against the real installed Zod package.
 *
 * Dev dependency tracks Zod 4; peerDependencies still allow Zod >=3.
 * These tests document the shared surface that `j`/`jod` and Remix
 * `defineStore` schemas rely on across both major versions.
 */
import { describe, it, expect } from "vitest";
import { j } from "../../utils/zod";
import { getZ } from "../../utils/zodUtils";
import { defineStore } from "../../frameworks/remix/defineStore";

describe("Zod peer compatibility (installed major)", () => {
  it("exposes z via getZ() for the installed Zod package", () => {
    const resolved = getZ();
    expect(resolved).toBeDefined();
    expect(typeof resolved.object).toBe("function");
    expect(typeof resolved.string).toBe("function");
  });

  it("j.object / j.string parse successfully with the real Zod z", () => {
    const schema = j.object({
      id: j.string(),
      count: j.number().int(),
    });

    expect(schema.parse({ id: "a", count: 1 })).toEqual({
      id: "a",
      count: 1,
    });
    expect(() => schema.parse({ id: "a", count: 1.5 })).toThrow();
  });

  it("defineStore validates with a real Zod schema (j alias)", async () => {
    const user = defineStore({
      name: "compatUser",
      schema: j.object({
        name: j.string().min(1),
        age: j.number().int().nonnegative(),
      }),
      defaults: { name: "Ada", age: 0 },
      handlers: {
        setAge: ({ current, form }) => ({
          ...current,
          age: Number(form.get("age")),
        }),
      },
    });

    const form = new FormData();
    form.set("_jods_handler", "setAge");
    form.set("age", "21");

    const result = await user.action({
      request: {
        formData: async () => form,
      } as Request,
    });

    expect(result).toEqual({ compatUser: { name: "Ada", age: 21 } });
  });

  it("supports Zod 4 deepPartial as a top-level helper when present", () => {
    // Use getZ() rather than `import { z } from "zod"` so classic
    // moduleResolution (this package's tsconfig) stays happy with Zod 4's
    // dual .d.ts/.d.cts packaging.
    const z = getZ();
    // Zod 3: object schemas expose .deepPartial(); Zod 4 moved this to
    // z.deepPartial(schema) (or dropped it in early 4.x). Prefer the
    // top-level form when available so j.deepPartial stays useful.
    if (typeof z.deepPartial === "function") {
      const schema = z.deepPartial(
        z.object({ nested: z.object({ value: z.string() }) })
      );
      expect(schema.parse({})).toEqual({});
      expect(schema.parse({ nested: {} })).toEqual({ nested: {} });
    } else {
      // Zod 3 path: method on object schemas
      const schema = z
        .object({ nested: z.object({ value: z.string() }) })
        .deepPartial();
      expect(schema.parse({})).toEqual({});
    }
  });
});