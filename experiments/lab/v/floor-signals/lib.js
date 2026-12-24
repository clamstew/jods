// Not a variant: the tracking store and app without any html engine.
export { store } from "../../shared/signals.js"; import { effect } from "../../shared/signals.js";
export const html = (...a) => a, mount = (root, render) => effect(render);
