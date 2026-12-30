/**
 * Everything for a component in one import:
 *
 * ```js
 * import { define, html, JodsElement, store } from "jods/web";
 * ```
 *
 * The same functions as in `jods`, `jods/element` and `jods/html`, all of them. A bundler leaves out what is not used. What not every
 * page needs has an entry of its own: `jods/history`, `jods/live`.
 *
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
export * from "../index";
export * from "../element/index";
export * from "../html/index";
