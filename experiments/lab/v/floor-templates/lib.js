// Not a variant: store and app without any html engine, to see what the engines add.
export { store } from "../../shared/store.js"; import { view } from "../../shared/store.js";
export const html = (...a) => a, mount = (root, render) => view(root, render);
