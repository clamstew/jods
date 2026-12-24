import { store } from "jods"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html";
/**
 * `later(s, "user", load(id))`: `s.user` is { waiting, error, value }, which a template can show. An answer that comes
 * after a newer question is dropped. The last value stays while the next one is on its way.
 */
export const later = (s, key, promise) => {
  const value = s[key]?.value;
  s[key] = { waiting: true, error: null, value };
  const mine = s[key], done = (next) => { if (s[key] === mine) s[key] = { waiting: false, error: null, ...next }; };
  promise.then((value) => done({ value }), (error) => done({ value, error: error || new Error("failed") }));
};
export { store, html, JodsElement, define };
