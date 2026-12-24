/** Symbol for identifying computed properties */
export const COMPUTED_SYMBOL = /*#__PURE__*/ Symbol.for("jods.cv"); // cv: computed
declare const ComputedBrand: unique symbol;
export type ComputedValue<T = any, S = any> = T & {
  (inst?: S): T;
  [COMPUTED_SYMBOL]?: true;
  markDirty?: () => void;
  __debugName?: string;
  readonly [ComputedBrand]?: true;
  [key: symbol]: unknown;
};
export function isComputed(value: any): value is ComputedValue<any, any> {
  return typeof value === "function" && value[COMPUTED_SYMBOL] === true;
}
