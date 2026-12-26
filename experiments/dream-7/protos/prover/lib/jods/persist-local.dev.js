import { persist as n } from "./persist-local.js";
const c = (s, t, r) => {
  try {
    return n(s, t, r);
  } catch (e) {
    if (typeof s?.subscribe != "function") {
      const o = [s, t, r?.key].find((i) => typeof i == "string");
      console.warn(
        `[jods] persist() of jods/persist/local takes the store first, and no storage. Write: persist(store, ${JSON.stringify(o ?? "jods")}).`
      );
    }
    throw e;
  }
};
export {
  c as persist
};
//# sourceMappingURL=persist-local.dev.js.map
