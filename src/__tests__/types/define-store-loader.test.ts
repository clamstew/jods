import { describe, expectTypeOf, it } from "vitest";
import { computed } from "../../computed";
import { defineStore as remixStore } from "../../frameworks/remix/defineStore";
import { defineStore as routerStore } from "../../frameworks/react-router/defineStore";

describe("defineStore() loader types", () => {
  const config = {
    name: "cart",
    schema: { parse: (value: any) => value },
    defaults: { items: [1], count: computed(() => 1) },
  };

  it.each([remixStore, routerStore])("a computed field is its value", (define) => {
    const cart = define(config as typeof config);
    const data = expectTypeOf(cart.loader).returns.resolves.toHaveProperty("cart");
    data.toHaveProperty("count").toEqualTypeOf<number>();
    data.toHaveProperty("items").toEqualTypeOf<number[]>();
  });
});
