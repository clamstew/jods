// @ts-nocheck
import { batch as run, open, close, isOpen } from "../core/store/engine";
const root = (s) => {
  const n = s?.[Symbol.for("jods.n")];
  if (!n || n.s.x !== n) throw new TypeError("batch expects a jods store root");
};
/** Subscribers hear about the writes in `fn` once, at the end. */
export const batch = (s, fn) => (root(s), run(fn));
export const beginBatch = (s) => (root(s), open());
export const commitBatch = close;
export const isBatchActive = isOpen;
