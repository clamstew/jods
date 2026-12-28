import type { Store } from "../core/store";
import { applySecurityFiltering, type FilterRules } from "./security";
import { NEVER_PERSIST, ALWAYS_PERSIST } from "./marks";
import type { PersistFilter } from "./types";

export { NEVER_PERSIST, ALWAYS_PERSIST, type FilterRules };

/**
 * Leaves private data out of what `jods/persist` saves:
 *
 * ```ts
 * persist(localStorage, user, { filter: filter({ denyList: ["password"] }) });
 * ```
 */
export const filter =
  (rules: FilterRules = {}): PersistFilter =>
  (state: any, store?: Store<any>) =>
    applySecurityFiltering(state, rules, store);
