import { JodsElement, define as real } from "../../../../../src/element/index.ts"; import { dev, say, defineLine } from "./say.js";
export { JodsElement };
export const define = !dev ? real : (name, ctor) => { if (!(ctor?.prototype instanceof HTMLElement)) say(defineLine(name), "the second argument is a class"); return real(name, ctor); };
export const html = () => say('import { html } from "jods/html"');
export const defineComponent = (name) => say(defineLine(name));
