/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
// Tagged templates. Each call site is parsed once, then cloned. A hole in the content becomes one
// empty text node: it shows a text itself, and anything else stands in front of it.

export { html, render } from "./runtime";
export { each } from "./each";
export type { HtmlValue, HtmlResult } from "./runtime";
export type { EachKeyFn, EachRenderFn, EachList } from "./each";
