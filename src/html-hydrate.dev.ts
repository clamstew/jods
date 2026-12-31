/** What `jods/html/hydrate` is in development: it says so when the HTML of the server is not what the template draws. */
import { html as published } from "./html/hydrate";

// An export of its own: a bundler leaves out what only happens in passing
export const html = /*#__PURE__*/ Object.assign(published, {
  miss: (root: any): void =>
    console.warn(`[jods/html] <${(root.host || root).localName}>: the HTML of the server did not match the template, so it was replaced.`),
});
export { render } from "./html/hydrate";
