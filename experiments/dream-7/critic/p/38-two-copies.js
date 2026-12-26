// Two copies of the library on one page: a widget brings its own (or one part uses import, another require)
import { computed, store } from "jods";
if (!globalThis.first) {
  globalThis.first = store({ n: 1 });
  import(String("/main.js?second"));
} else {
  const total = computed(() => first.n * 2), before = total();
  first.n = 5;
  console.log("computed() of copy 2 reads a store of copy 1:", before, "then", total(), "(should be 2 then 10)");
}
