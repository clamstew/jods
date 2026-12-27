/**
 * Symbol to mark properties that should never be persisted.
 * The same in every copy: persist() without the filter refuses a store that has it.
 */
export const NEVER_PERSIST = /*#__PURE__*/ Symbol.for("jods.neverPersist");

/**
 * Symbol to mark properties that should always be persisted
 */
export const ALWAYS_PERSIST = /*#__PURE__*/ Symbol.for("jods.alwaysPersist");
