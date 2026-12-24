import { html as real, render as draw } from "../../../../../src/html/index.ts"; import { say, defineLine } from "./say.js";
if (process.env.NODE_ENV !== "production") Object.getPrototypeOf(real``).key = (id) => say("html`<li key=${id}>...`", "the key goes on the first tag");
export const html = real;
export const render = process.env.NODE_ENV === "production" ? draw : (root, result) => { if (!root?.nodeType) say("render(root, html`...`)"); return draw(root, result); };
export const define = (name) => say(defineLine(name)), defineComponent = define, component = define;
