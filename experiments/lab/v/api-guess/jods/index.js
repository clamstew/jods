// Take what people write from memory: one import path under any name, define(name, draw), persist in either order, undo and redo.
import { computed as real } from "../../../../../src/index.ts"; import { app } from "../../api-app/lib.js"; import { persist as local } from "../../../../../src/persist/local.ts"; import { history, History } from "../../../../../src/history/index.ts"; import { html } from "../../../../../src/html/index.ts"; import { sync as both } from "../../../../../src/sync/index.ts";
export { store, isComputed, diff, json, onUpdate } from "../../../../../src/index.ts"; export { history, html };
export const define = (name, draw) => { app(name, () => ({}), draw); }, defineComponent = define;
export const persist = (...args) => { const store = args.find((a) => typeof a?.subscribe == "function"), key = args.find((a) => typeof a == "string") ?? args.find((a) => typeof a?.key == "string")?.key; if (!store || !key) throw new TypeError('persist(store, "key")'); return local(store, key); };
export const sync = (a, b) => (typeof a?.subscribe == "function" ? both(b, a) : both(a, b));
export const computed = (fn) => { const c = real(fn); return Object.defineProperty(c, "value", { get: () => c() }); };
History.prototype.undo = History.prototype.back; History.prototype.redo = History.prototype.forward;
Object.getPrototypeOf(html``).key = function (id) { throw new TypeError("Write: html`<li key=${id}>...`, the key goes on the first tag"); };
