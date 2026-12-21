/**
 * Declaration emit fixture: exported store() values must name public types.
 */
import { store, computed } from "jods";

export const s = store({
  a: 1,
  doubled: computed(function (this: { a: number }) {
    return this.a * 2;
  }),
});
