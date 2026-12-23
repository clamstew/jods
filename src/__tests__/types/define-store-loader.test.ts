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
    type Data = Awaited<ReturnType<typeof cart.loader>>;
    expectTypeOf<Data["cart"]["count"]>().toEqualTypeOf<number>();
    expectTypeOf<Data["cart"]["items"]>().toEqualTypeOf<number[]>();
  });
});
