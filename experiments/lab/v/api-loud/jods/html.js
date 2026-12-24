import { html as real, render as draw } from "../../../../../src/html/index.ts"; import { dev, say, defineLine } from "./say.js";
if (dev) Object.getPrototypeOf(real``).key = (id) => say("html`<li key=${id}>...`", "the key goes on the first tag");
export const html = real;
export const render = !dev ? draw : (root, result) => { if (!root?.nodeType) say("render(root, html`...`)"); return draw(root, result); };
export const define = (name) => say(defineLine(name)), defineComponent = define, component = define;
