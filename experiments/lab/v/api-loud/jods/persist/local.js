import { persist as real } from "../../../../../../src/persist/local.ts"; import { say, isStore } from "../say.js";
export const persist = process.env.NODE_ENV === "production" ? real : (s, key, o) => { if (!isStore(s)) say(`persist(store, "${typeof s == "string" ? s : o?.key || "my-app"}")`, "the store comes first"); return real(s, key, o); };
