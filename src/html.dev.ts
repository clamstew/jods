/** `jods/html` in development. See `src/index.dev.ts`: hints only, the module itself is the published one. */
import { html as html0 } from "./html";
import { hint } from "./dev/hint";

export * from "./html";

/** `.key(id)` still fails as before. This says where the key goes. */
function withHints(tag: typeof html0): typeof html0 {
  const proto = Object.getPrototypeOf(tag``);
  if (!Object.hasOwn(proto, "key"))
    Object.defineProperty(proto, "key", {
      configurable: true,
      get: () =>
        hint("A template has no .key(). The key goes on its first tag: html`<li key=${item.id}>...</li>`."),
      set(value) {
        Object.defineProperty(this, "key", { value, configurable: true, writable: true, enumerable: true });
      },
    });
  return tag;
}

// Not a plain re-export: a bundler could leave this file out of the page then
export const html = withHints(html0);
